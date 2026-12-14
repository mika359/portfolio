"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CHRISTMAS } from "@/lib/season";
import { drift } from "./drift";

const TOP = 18; // the card's top edge inside the drawing
const HEIGHT = 40;

/**
 * Snow that has settled on the top edge of a card. Put it as a child of a `.card` that is
 * positioned (`relative` or `sticky`) and does not clip (`overflow-hidden`).
 */
export default function SnowCap() {
  return CHRISTMAS ? <Drift /> : null;
}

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
