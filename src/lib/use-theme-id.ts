"use client";

import { useEffect, useState } from "react";

/** A live attribute of <html>. `undefined` until mounted, `null` when absent. */
function useRootAttr(name: string): string | null | undefined {
  const [v, setV] = useState<string | null>();
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setV(root.getAttribute(name));
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: [name] });
    return () => mo.disconnect();
  }, [name]);
  return v;
}

/** The theme on <html> right now, including picker hover previews. */
export const useThemeId = () => useRootAttr("data-theme");

/** True while the road scene stands in for the classic header. */
export function useRoadOn(): boolean {
  const theme = useRootAttr("data-theme"), road = useRootAttr("data-road");
  return theme === "restarea" && road !== "off";
}
