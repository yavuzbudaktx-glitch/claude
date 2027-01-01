"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";

/**
 * The keyboard sheet, on "?".
 *
 * Rest Area has grown a fair number of shortcuts and none of them were
 * written down anywhere, which makes them shortcuts only for whoever built
 * them. This lists what the app actually binds.
 *
 * Opened by pressing ? anywhere outside a text field, or from the command
 * palette's "Keyboard shortcuts" entry.
 */

const GROUPS: Array<{ title: string; items: Array<[string[], string]> }> = [
  {
    title: "Anywhere",
    items: [
      [["⌘", "K"], "Open the command palette"],
      [["?"], "Show this sheet"],
      [["Esc"], "Close whatever is open"],
    ],
  },
  {
    title: "In the palette",
    items: [
      [["↑", "↓"], "Move through results"],
      [["↵"], "Run the highlighted command"],
      [["Esc"], "Close the palette"],
    ],
  },
  {
    // Everything here is the palette plus a word, because that is how these
    // are actually reached — there are no separate single-key bindings, and
    // listing imaginary ones would be worse than listing nothing.
    title: "Then type…",
    items: [
      [["go"], "Jump to any card"],
      [["hide"], "Show or hide a card by name"],
      [["theme"], "Switch between all 23 looks"],
      [["compact"], "Tighter spacing, more on one screen"],
      [["news"], "Switch the headlines category"],
    ],
  },
];

export function ShortcutsSheet() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) { e.preventDefault(); setOpen(false); return; }
      if (e.key !== "?") return;
      // Never steal "?" from somewhere the user is writing.
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("morning:open-shortcuts", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("morning:open-shortcuts", onOpen);
    };
  }, [open]);

  // Zuya is a separate app with its own chrome and none of these bindings.
  if (pathname?.startsWith("/zuya")) return null;
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center p-4"
      style={{ background: "color-mix(in srgb, var(--bg) 62%, transparent)", backdropFilter: "blur(6px)" }}
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
    >
      <div
        className="card w-full max-w-[640px] animate-fadeIn max-h-[85vh] overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="headrule">
          <span className="dot" aria-hidden />
          <span className="text-[14px] font-semibold tracking-tight text-ink">Keyboard shortcuts</span>
          <button onClick={() => setOpen(false)} className="ml-auto text-muted-2 hover:text-accent transition" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-5">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="label mb-2">{g.title}</div>
              <ul className="divide-rule">
                {g.items.map(([keys, what], i) => (
                  <li key={i} className="flex items-center gap-3 py-1.5">
                    <span className="flex items-center gap-1 shrink-0 min-w-[108px]">
                      {keys.map((k) => <kbd key={k} className="kbd">{k}</kbd>)}
                    </span>
                    <span className="text-[13px] text-ink-soft">{what}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-[12px] text-muted pt-1">
            With the mouse: <span className="text-ink-soft">Edit layout</span> above the cards lets you
            drag them into any order or hide the ones you don&rsquo;t use, and the chevron on a card
            collapses it to its title.
          </p>
        </div>
      </div>
    </div>
  );
}
