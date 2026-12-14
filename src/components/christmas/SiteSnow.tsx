"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "@/lib/theme";
import { TAU, makeCanvas, pick, rand } from "./ascii";

/*
 * Snow over the whole site, on two fixed canvases: a dense fine one behind the content and a
 * thin, see-through one in front of it (below the navbar).
 */

interface Kind {
  front: boolean;
  per: number; // screen area (CSS px²) for one flake
  max: number;
  size: [number, number];
  speed: [number, number];
  sway: [number, number];
  alpha: [number, number];
  glyphs: string; // empty: drawn as a six-pointed flake that turns
}

const KINDS: Kind[] = [
  { front: false, per: 6500, max: 260, size: [7, 10], speed: [13, 24], sway: [3, 8], alpha: [0.3, 0.55], glyphs: "··.'" },
  { front: false, per: 19000, max: 90, size: [10, 14], speed: [25, 40], sway: [7, 15], alpha: [0.5, 0.75], glyphs: "*+*·" },
  { front: true, per: 48000, max: 30, size: [9, 13], speed: [30, 46], sway: [8, 16], alpha: [0.3, 0.5], glyphs: "*+*·" },
  { front: true, per: 66000, max: 22, size: [9, 17], speed: [42, 64], sway: [12, 24], alpha: [0.4, 0.68], glyphs: "" },
];

interface Flake {
  x: number;
  y: number;
  v: number;
  amp: number;
  f: number;
  ph: number;
  size: number;
  g: string;
  a: number;
  spin: number;
}

const newFlake = (k: Kind, w: number, h: number): Flake => ({
  x: Math.random() * w,
  y: Math.random() * h,
  v: rand(...k.speed),
  amp: rand(...k.sway),
  f: rand(0.4, 1.3),
  ph: rand(0, TAU),
  size: Math.round(rand(...k.size)),
  g: k.glyphs ? pick(k.glyphs) : "",
  a: rand(...k.alpha),
  spin: rand(-0.7, 0.7),
});

function flakeImage(side: number, color: string) {
  const c = makeCanvas(side, side);
  const g = c.getContext("2d")!;
  g.strokeStyle = color;
  g.lineCap = "round";
  g.translate(side / 2, side / 2);
  g.scale(side / 64, side / 64);
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -28);
    g.moveTo(0, -15);
    g.lineTo(-8, -23);
    g.moveTo(0, -15);
    g.lineTo(8, -23);
    g.stroke();
  }
  return c;
}

export default function SiteSnow() {
  const backRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  // kept here, so a theme change recolours the snow without moving it
  const state = useRef<{ w: number; h: number; t: number; flakes: Flake[][] }>({ w: 0, h: 0, t: 1.3, flakes: KINDS.map(() => []) });
  const { theme } = useTheme();

  useEffect(() => {
    const back = backRef.current;
    const front = frontRef.current;
    const bg = back?.getContext("2d");
    const fg = front?.getContext("2d");
    if (!back || !front || !bg || !fg) return;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dark = theme === "dark";
    const glyphColor = dark ? "#e8f4ff" : "#4f7fb3";
    const flakeColor = dark ? "#eef7ff" : "#5b88b8";
    const family = getComputedStyle(document.body).getPropertyValue("--font-jetbrains").trim() || '"JetBrains Mono"';
    const images = new Map<string, HTMLCanvasElement>();
    const s = state.current;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    let alive = true;

    // every glyph is drawn once per size and then only copied
    const image = (glyph: string, size: number) => {
      const key = `${glyph}${size}`;
      let img = images.get(key);
      if (!img) {
        if (!glyph) img = flakeImage(size * dpr, flakeColor);
        else {
          img = makeCanvas(size * 1.4 * dpr, size * 1.4 * dpr);
          const g = img.getContext("2d")!;
          g.font = `700 ${size * dpr}px ${family}, ui-monospace, Consolas, monospace`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillStyle = glyphColor;
          g.fillText(glyph, img.width / 2, img.height / 2);
        }
        images.set(key, img);
      }
      return img;
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = back.clientWidth;
      const h = back.clientHeight;
      for (const c of [back, front]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      images.clear();
      KINDS.forEach((kind, i) => {
        const list = s.flakes[i];
        if (s.w && s.h) {
          for (const f of list) {
            f.x *= w / s.w;
            f.y *= h / s.h;
          }
        }
        const n = Math.min(kind.max, Math.round((w * h) / kind.per));
        list.length = Math.min(list.length, n);
        while (list.length < n) list.push(newFlake(kind, w, h));
      });
      s.w = w;
      s.h = h;
    };

    const draw = (dt: number) => {
      s.t += dt;
      for (const ctx of [bg, fg]) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, s.w, s.h);
      }
      KINDS.forEach((kind, i) => {
        // without motion, nothing is left lying over the text
        if (reduced && kind.front) return;
        const ctx = kind.front ? fg : bg;
        for (const f of s.flakes[i]) {
          f.y += f.v * dt;
          if (f.y > s.h + f.size) {
            f.y = -f.size;
            f.x = Math.random() * s.w;
          }
          const x = f.x + Math.sin(s.t * f.f + f.ph) * f.amp;
          const img = image(f.g, f.size);
          const side = img.width / dpr;
          ctx.globalAlpha = f.a;
          if (f.g) ctx.drawImage(img, x - side / 2, f.y - side / 2, side, side);
          else {
            ctx.save();
            ctx.translate(x, f.y);
            ctx.rotate(s.t * f.spin + f.ph);
            ctx.drawImage(img, -side / 2, -side / 2, side, side);
            ctx.restore();
          }
        }
      });
    };

    const loop = (now: number) => {
      if (!alive) return;
      const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
      last = now;
      draw(dt);
      raf = requestAnimationFrame(loop);
    };
    const onResize = () => {
      resize();
      if (reduced) draw(0);
    };

    const start = () => {
      if (!alive) return;
      resize();
      window.addEventListener("resize", onResize);
      if (reduced) draw(0);
      else {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };

    const fonts = document.fonts
      ? Promise.race([document.fonts.load(`700 12px ${family}`), new Promise((r) => setTimeout(r, 1500))])
      : Promise.resolve();
    fonts.then(start, start);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [theme]);

  return (
    <>
      <canvas ref={backRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 h-full w-full print:hidden" />
      <canvas ref={frontRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 h-full w-full print:hidden" />
    </>
  );
}
