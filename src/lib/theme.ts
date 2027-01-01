import { isVault } from "@/lib/app-config";

// Theme variants. Each variant is a class applied to the <html> element;
// the class flips a curated set of CSS variables AND attaches a body class
// for variant-specific shape/typography overrides in globals.css.
//
// Themes are NOT the same as light/dark. Light/dark is the `.dark` class;
// theme variants stack on top to change the entire visual character of the
// site. `kind` splits the picker into two sections: "concept" themes carry a
// full atmosphere (texture, motion, bespoke card chrome); "theme" entries
// are clean palettes/looks.

export type ThemeId =
  
  | "restarea"
  | "aurora" | "galaxy" | "forest" | "water" | "rain" | "sunset"
  | "terminal" | "mono"
  | "newspaper" | "blueprint" | "comic"
  | "stainedglass" | "deco" | "cyberpunk"
  | "renaissance" | "marble" | "subway"
  | "ottoman" | "y2k" | "brutalist" | "bauhaus" | "retro"
  | "sakura";

export type ThemeKind = "concept" | "theme";

export const THEMES: Array<{
  id: ThemeId; label: string; description: string; kind: ThemeKind;
}> = [
  { id: "restarea",     label: "Rest Area",    kind: "concept", description: "A roadside stop where the road is your day: real sun, real weather, and the car is now." },
  // ---- CONCEPTS: themes that change the IDENTITY of the site (different
  //                typography, card chrome, decorative chrome — you'd
  //                recognise the look as "a newspaper" or "a comic book").
  { id: "newspaper",    label: "Newspaper",    kind: "concept", description: "Times-style serif type, columns, drop-caps, hairline ruling — like reading a Sunday paper." },
  { id: "comic",        label: "Comic",        kind: "concept", description: "Halftone dots, ink-line panels, KAPOW red, offset hard shadows — your dashboard as a comic book." },
  { id: "blueprint",    label: "Blueprint",    kind: "concept", description: "Architect's drafting page — white technical strokes on cyan, corner brackets, drafting grid." },
  { id: "terminal",     label: "Terminal",     kind: "concept", description: "Mono-typography, sharp corners, green phosphor, CRT scanlines — day or night." },
  { id: "ottoman",      label: "Mosaic",       kind: "concept", description: "Iznik çini — cobalt and turquoise tilework, coral carnations, eight-pointed stars, hand-laid grout." },
  { id: "stainedglass", label: "Stained Glass",kind: "concept", description: "Leaded cathedral panes — jewel reds, sapphire, emerald, with light spilling through the glazing." },
  { id: "deco",         label: "Art Deco",     kind: "concept", description: "1920s glamour — gold geometry on deep emerald & black, sunburst-crowned cards, high-contrast serif." },
  { id: "cyberpunk",    label: "Cyberpunk",    kind: "concept", description: "Neon at midnight — hot pink + electric cyan over deep indigo, scanlines, holographic shimmer." },
  { id: "mono",         label: "Mono",         kind: "concept", description: "Pure black & white, hard edges, heavy rules — brutalist clarity." },
  { id: "renaissance",  label: "Renaissance",  kind: "concept", description: "Oil paintings in gold-leaf frames. Burnt umber, cream, gilt; Trajan-ish serif type; brushed-canvas card grain." },
  { id: "marble",       label: "Marble",       kind: "concept", description: "Carrara on white — veined slab surfaces, gold-leaf accents, columnar dividers, classical serif." },
  { id: "y2k",          label: "Y2K",          kind: "concept", description: "Chrome gradients, bubble buttons, lens flares and early-internet gloss." },
  { id: "brutalist",    label: "Brutalist",    kind: "concept", description: "Raw board-formed concrete, oversized type, heavy slabs — a Soviet monument of a page." },
  { id: "bauhaus",      label: "Bauhaus",      kind: "concept", description: "Primary red, blue and yellow, hard geometry and heavy grotesque type." },
  { id: "retro",        label: "Retro PC",     kind: "concept", description: "Beige hardware, pixel type, chunky window chrome and a CRT desktop." },
  { id: "subway",       label: "Karnak",       kind: "concept", description: "Ancient Egypt — limestone ashlar, carved hieroglyph registers, papyrus panels in gold, lapis and carnelian." },
  // ---- THEMES: atmospheric palettes — same site, different mood/colour.
  { id: "aurora",       label: "Aurora Glass", kind: "theme",   description: "Default — frosted cards, cyan accent, drifting aurora background." },
  { id: "galaxy",       label: "Galaxy",       kind: "theme",   description: "Deep space — violet nebula, a dense drifting starfield behind everything." },
  { id: "forest",       label: "Forest",       kind: "theme",   description: "A living woodland — sun shafts through the canopy, drifting leaves, bark-grain cards." },
  { id: "water",        label: "Water",        kind: "theme",   description: "Submerged in a turquoise sea — flowing caustics, streaming bubbles, deep aqua glow." },
  { id: "rain",         label: "Rain",         kind: "theme",   description: "A storm at the window — slate sky, three parallax sheets of rain streaking down the whole page." },
  { id: "sunset",       label: "Sunset",       kind: "theme",   description: "Golden hour at the coast — peach sky, a slowly sinking sun, long horizon afterglow." },
  { id: "sakura",       label: "Sakura",       kind: "theme",   description: "Cherry blossom — soft pinks, warm paper, and petals drifting down the page." },
];

const KEY = "brief.theme.v1";

/** What a browser with no saved theme gets. The road belongs to the dashboard;
 *  the vault deployment and Zuya keep their own look. */
export const DEFAULT_THEME: ThemeId = isVault ? "aurora" : "restarea";
export const ownLook = (path: string) => isVault || path.startsWith("/zuya");

const VALID: ThemeId[] = [
  "restarea",
  "aurora", "galaxy", "forest", "water", "rain", "sunset",
  "ottoman", "stainedglass", "deco", "cyberpunk",
  "y2k", "brutalist", "bauhaus", "retro",
  "renaissance", "marble", "subway",
  "terminal", "mono",
  "newspaper", "blueprint", "comic",
  "sakura",
];
const NON_DEFAULT = VALID.filter((v) => v !== "aurora");

export function getTheme(): ThemeId {
  if (typeof window === "undefined") return DEFAULT_THEME;
  try {
    const v = localStorage.getItem(KEY) as ThemeId | null;
    return v && VALID.includes(v) ? v : DEFAULT_THEME;
  } catch { return DEFAULT_THEME; }
}

export function applyTheme(id: ThemeId) {
  withViewTransition(() => applyThemeDom(id));
  setThemeLocal(id);
}

// Write ONLY the paint cache. The cross-device source of truth is the `theme`
// key in the synced prefs blob (see ThemeRestorer); this is what the inline
// boot script reads to avoid a flash of the default theme on next load.
/**
 * Run a DOM change inside a View Transition, so the page crossfades from the
 * old look to the new one instead of snapping.
 *
 * Only for changes the user has COMMITTED. Hover previews in the theme picker
 * call applyThemeDom directly — crossfading each one would turn skimming the
 * list into a slideshow.
 *
 * Falls through to a plain call when the browser has no View Transitions or
 * the user asked for reduced motion.
 */
export function withViewTransition(fn: () => void) {
  if (typeof document === "undefined") { fn(); return; }
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || typeof doc.startViewTransition !== "function") { fn(); return; }
  doc.startViewTransition(fn);
}

export function setThemeLocal(id: ThemeId) {
  try { localStorage.setItem(KEY, id); } catch { /* noop */ }
}

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === "string" && (VALID as string[]).includes(v);
}

// Apply theme to the DOM without writing to localStorage. Used for hover
// previews in the picker, so peeking at a theme never overwrites the user's
// actual saved choice (the previous code wrote to localStorage on every
// hover, which is why the theme sometimes "reverted" after a refresh).
export function applyThemeDom(id: ThemeId) {
  if (typeof document === "undefined") return;
  if (id === "restarea" && ownLook(window.location.pathname)) id = "aurora";
  const root = document.documentElement;
  for (const v of NON_DEFAULT) root.classList.remove(`theme-${v}`);
  if (id !== "aurora") root.classList.add(`theme-${id}`);
  root.setAttribute("data-theme", id);
}

// Inline script that runs in <head> before paint so we never get a flash
// of the default theme on top of the user's saved choice.
export const THEME_BOOT_SCRIPT = `
  (function() {
    try {
      var v = localStorage.getItem(${JSON.stringify(KEY)});
      var ok = ['aurora','restarea','galaxy','forest','water','rain','sunset','ottoman','stainedglass','deco','cyberpunk','y2k','brutalist','bauhaus','retro','renaissance','marble','subway','terminal','mono','newspaper','blueprint','comic','sakura'];
      var root = document.documentElement;
      var zuya = location.pathname.indexOf('/zuya') === 0;
      var id = v && ok.indexOf(v) >= 0 ? v : zuya ? 'aurora' : ${JSON.stringify(DEFAULT_THEME)};
      if (zuya && id === 'restarea') id = 'aurora';
      if (id !== 'aurora') root.classList.add('theme-' + id);
      root.setAttribute('data-theme', id);
    } catch (e) {}
  })();
`;
