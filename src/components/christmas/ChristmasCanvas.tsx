"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import type { ChristmasColors } from "@/lib/season";
import { useTheme } from "@/lib/theme";
import { createChristmasScene } from "./scene";

/**
 * Seasonal replacement for the lion in the hero: a Christmas scene drawn with characters.
 * The engine is plain canvas code (scene.js, art.js, greeting.js). It reads the space to keep
 * clear for the text from [data-lion-avoid] and the place of the greeting from
 * [data-xmas-greeting], both inside the parent of the canvas.
 */
export default function ChristmasCanvas({ colors }: { colors: ChristmasColors }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ReturnType<typeof createChristmasScene> | null>(null);
  const { theme } = useTheme();
  const { t } = useI18n();
  const text = t("christmas.greeting");
  const latest = useRef({ theme, colors, text });

  // Declared before the effect below, so the values are current when the scene is created.
  useEffect(() => {
    latest.current = { theme, colors, text };
    const scene = sceneRef.current;
    scene?.setTheme(theme);
    scene?.setColors(colors);
    scene?.setText(text);
  }, [theme, colors, text]);

  useEffect(() => {
    if (!ref.current) return;
    const scene = createChristmasScene(ref.current, latest.current);
    sceneRef.current = scene;
    return () => {
      scene.destroy();
      sceneRef.current = null;
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
