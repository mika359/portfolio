"use client";

import { useEffect, useRef } from "react";
import { useChristmasColors } from "@/lib/season";
import { useTheme } from "@/lib/theme";
import { ChristmasArt as Art } from "./art";
import { asciify, clamp, makeCanvas, makeGlow, shimmerSprite } from "./ascii";

const GLOW = 1.35; // radius of the glow, in moon widths
const NAV = 64; // height of the navbar, CSS px

/** The moon of the hero scene, kept in the corner of the screen on every page, behind the content. */
export default function SiteMoon() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const colors = useChristmasColors();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const glowImg = makeGlow(colors === "blue" ? "150,215,255" : "255,238,170");
    const family = getComputedStyle(document.body).getPropertyValue("--font-jetbrains").trim() || '"JetBrains Mono"';
    let moon: ReturnType<typeof asciify> | null = null;
    let size = 0; // canvas side, device pixels
    let t = 1.3;
    let timer = 0;
    let alive = true;

    const draw = () => {
      if (!moon) return;
      const c = size / 2;
      const r = moon.canvas.width * GLOW;
      const dark = theme === "dark";
      ctx.clearRect(0, 0, size, size);
      ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
      ctx.globalAlpha = (dark ? 1 : 0.45) * (0.42 + 0.05 * Math.sin(t * 0.8));
      ctx.drawImage(glowImg, c - r, c - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(moon.canvas, Math.round(c - moon.canvas.width / 2), Math.round(c - moon.canvas.height / 2));
    };

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const small = vw < 700;
      // the same place and size the moon had in the hero scene
      const d = small ? clamp(vw * 0.15, 48, 68) : clamp((vh - NAV) * 0.135, 70, 150);
      const x = small ? vw - d * 0.85 : vw * 0.925;
      const y = small ? NAV + d * 0.8 : NAV + (vh - NAV) * 0.15;
      const side = d * (GLOW * 2);

      size = Math.round(side * dpr);
      canvas.width = size;
      canvas.height = size;
      canvas.style.width = `${side}px`;
      canvas.style.height = `${side}px`;
      canvas.style.left = `${x - side / 2}px`;
      canvas.style.top = `${y - side / 2}px`;

      const src = makeCanvas(d * dpr, d * dpr);
      Art.moon(src.getContext("2d", { willReadFrequently: true })!, src.width, src.height);
      const cw = Math.max(2, Math.round(2.2 * dpr));
      moon = asciify(src, {
        cw,
        ch: Math.round(cw * 1.65),
        theme,
        colors,
        font: `${family}, ui-monospace, Consolas, monospace`,
        kind: "moon",
        under: 0.6,
      });
      draw();
    };

    const start = () => {
      if (!alive) return;
      build();
      window.addEventListener("resize", build);
      if (reduced) return;
      timer = window.setInterval(() => {
        if (document.hidden || !moon) return;
        t += 0.11;
        shimmerSprite(moon, 0.01);
        draw();
      }, 110);
    };

    const fonts = document.fonts
      ? Promise.race([document.fonts.load(`800 12px ${family}`), new Promise((r) => setTimeout(r, 1500))])
      : Promise.resolve();
    fonts.then(start, start);

    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("resize", build);
    };
  }, [theme, colors]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed z-0 print:hidden" />;
}
