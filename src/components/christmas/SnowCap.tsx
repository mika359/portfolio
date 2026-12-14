"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CHRISTMAS } from "@/lib/season";
import { drift } from "./drift";
import { FROST, frost } from "./frost";

const TOP = 18; // the card's top edge inside the drawing
const HEIGHT = 40;

/**
 * Snow that has settled on the top edge of a card, and frost around its edges. Put it as a child
 * of a `.card` that is positioned (`relative` or `sticky`) and does not clip (`overflow-hidden`).
 */
export default function SnowCap() {
  return CHRISTMAS ? (
    <>
      <Frost />
      <Drift />
    </>
  ) : null;
}

/** Below the content (-z-10) and above the card's own background, so the text stays readable. */
function Frost() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <span aria-hidden="true" className="frost pointer-events-none absolute -inset-px -z-10 block rounded-[inherit] print:hidden">
      {CORNERS.map(([place, turn], i) => (
        <svg key={place} width={FROST} height={FROST} viewBox={`0 0 ${FROST} ${FROST}`} className={`absolute ${place} ${turn}`}>
          <path d={frost(`${id}-${i}`)} fill="none" style={{ stroke: "var(--frost-line)" }} strokeWidth="1" strokeLinecap="round" />
        </svg>
      ))}
    </span>
  );
}

// the pattern is drawn for the top left corner and mirrored into the other three
const CORNERS = [
  ["left-0 top-0", ""],
  ["right-0 top-0", "-scale-x-100"],
  ["left-0 bottom-0", "-scale-y-100"],
  ["right-0 bottom-0", "-scale-100"],
];

function Drift() {
  const ref = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);
  // every card gets its own shape, which stays the same between renders
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const shape = width > 60 ? drift(width, TOP, id) : null;

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute -left-px -right-px block print:hidden"
      style={{ top: -(TOP + 1), height: HEIGHT }}
    >
      {shape && (
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} className="block overflow-visible">
          <defs>
            <linearGradient id={`snow-${id}`} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
              <stop offset="0.3" style={{ stopColor: "var(--snow-top)" }} />
              <stop offset="1" style={{ stopColor: "var(--snow-bottom)" }} />
            </linearGradient>
          </defs>
          <path d={shape.body} transform="translate(0 2.5)" style={{ fill: "var(--snow-shade)" }} />
          {shape.icicles.map((d, i) => (
            <path key={i} d={d} style={{ fill: "var(--snow-bottom)" }} opacity="0.85" />
          ))}
          <path d={shape.body} fill={`url(#snow-${id})`} style={{ stroke: "var(--snow-line)" }} strokeWidth="1" />
          {shape.glints.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="1.1" style={{ fill: "var(--snow-glint)" }} />
          ))}
        </svg>
      )}
    </span>
  );
}
