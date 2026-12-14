"use client";

import { useSyncExternalStore } from "react";

/**
 * Seasonal decorations: the Christmas hero scene, the snow, the moon and the snow on the cards.
 * Set to false after the holidays and the lion comes back.
 */
export const CHRISTMAS: boolean = true;

/**
 * Palette of the decorations, changed by the ❄ button. It is kept on <html data-xmas="..."> so the
 * hero and the moon share it, also between pages.
 */
export type ChristmasColors = "festive" | "blue";

const listeners = new Set<() => void>();

const read = (): ChristmasColors =>
  document.documentElement.dataset.xmas === "blue" ? "blue" : "festive";

export function setChristmasColors(colors: ChristmasColors) {
  document.documentElement.dataset.xmas = colors;
  listeners.forEach((cb) => cb());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function useChristmasColors(): ChristmasColors {
  return useSyncExternalStore(subscribe, read, () => "festive" as ChristmasColors);
}
