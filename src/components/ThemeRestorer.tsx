"use client";

import { useEffect, useRef } from "react";
import { usePref, usePrefsLoaded } from "@/components/PrefsProvider";
import { applyThemeDom, getTheme, ownLook, setThemeLocal, isThemeId, type ThemeId } from "@/lib/theme";
import { DENSITY_KEY, type Density } from "@/lib/dashboard-blocks";

// The theme now SYNCS ACROSS DEVICES.
//
// It used to live only in localStorage, which is why picking a theme on the
// laptop never reached the phone. It now rides the same per-key versioned
// prefs blob as everything else (see PrefsProvider): each key carries its own
// version stamp and every write re-reads and merges, so a stale device can't
// clobber a newer choice, and a Realtime subscription pushes the change live.
//
// localStorage is still written, but only as a PAINT CACHE: the inline boot
// script in <head> reads it to set the theme class before first paint, which
// is what stops the flash of the default theme. The cloud value is the source
// of truth and overwrites the cache whenever the two disagree.
export function ThemeRestorer() {
  const loaded = usePrefsLoaded();
  const [remote, setRemote] = usePref<ThemeId | "">("theme", "");
  const [moved, setMoved] = usePref<boolean>("theme.restarea.v1", false);
  // Belt-and-suspenders for the class itself: the boot script sets it before
  // paint, but anything that re-renders <html>'s attributes during hydration
  // can strip it, so re-apply the cached value once on mount.
  const bootedRef = useRef(false);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    applyThemeDom(getTheme());
  }, []);

  useEffect(() => {
    // Wait for the blob to arrive — before that `remote` is just the fallback
    // and would look like "no theme chosen", which must not clear a local pick.
    if (!loaded) return;
    // The redesign is the new default, so everyone is moved onto it once. The
    // flag syncs, so a theme picked afterwards is never overridden again.
    if (!moved && !ownLook(window.location.pathname)) {
      setMoved(true);
      setRemote("restarea");
      applyThemeDom("restarea");
      setThemeLocal("restarea");
      return;
    }
    if (!isThemeId(remote)) return;
    if (remote === getTheme()) return;
    applyThemeDom(remote);
    setThemeLocal(remote);
  }, [loaded, remote, moved, setMoved, setRemote]);

  return <DensityRestorer />;
}

// Density rides the same synced blob, so choosing compact on the desktop
// holds there next time rather than resetting every visit. Unlike the theme
// it gets no boot script: there is no flash to prevent, because spacing
// settling a frame later is not something you can see.
function DensityRestorer() {
  const [density] = usePref<Density>(DENSITY_KEY, "comfortable");
  useEffect(() => {
    document.documentElement.setAttribute("data-density", density === "compact" ? "compact" : "comfortable");
  }, [density]);
  return null;
}
