"use client";

import type { ReactNode } from "react";
import { useRoadOn } from "@/lib/use-theme-id";

/** The greeting, summary, ribbon and clock every other theme uses. CSS hides it
 *  before paint when the road is showing; this then stops it running at all. */
export function ClassicHero({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`classic-hero ${className}`}>{useRoadOn() ? null : children}</div>;
}
