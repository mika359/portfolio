"use client";

import { CHRISTMAS } from "@/lib/season";
import SiteMoon from "./SiteMoon";
import SiteSnow from "./SiteSnow";

/** Decorations behind and in front of every page. The order matters: snow falls in front of the moon. */
export default function SeasonDecor() {
  if (!CHRISTMAS) return null;
  return (
    <>
      <SiteMoon />
      <SiteSnow />
    </>
  );
}
