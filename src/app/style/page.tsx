"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, Check, Flame, Plus, Trophy } from "lucide-react";
import { Card } from "@/components/Card";
import { FormGuide, MiniBars, ProgressRing, Sparkline } from "@/components/charts/Charts";
import { DashboardGrid } from "@/components/dashboard/DashboardGrid";
import { DayRibbon } from "@/components/widgets/DayRibbon";
import { HabitsCard } from "@/components/widgets/HabitsCard";
import { PrayerChecklist } from "@/components/widgets/PrayerTimes";
import { THEMES, applyThemeDom, type ThemeId } from "@/lib/theme";

// A living style guide for Rest Area.
//
// Every surface the dashboard uses, on one page, with fixed content and no
// network calls — so a change to the design system can be judged across all 23
// themes in both light and dark without signing in or waiting on an upstream.
// The dashboard itself can't do this job: its cards are mostly data-driven, so
// half of what you'd want to look at is a loading skeleton.
//
// Not linked from the app. Open /style when working on the look.

function Swatch({ name, varName }: { name: string; varName: string }) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <span
        className="h-7 w-7 rounded-lg border border-[var(--rule)] shrink-0"
        style={{ background: `var(${varName})` }}
      />
      <span className="min-w-0">
        <span className="block text-[11.5px] leading-tight truncate">{name}</span>
        <span className="block metalabel truncate">{varName}</span>
      </span>
    </div>
  );
}

const SWATCHES: Array<[string, string]> = [
  ["Background", "--bg"], ["Paper", "--paper"], ["Ink", "--ink"], ["Ink soft", "--ink-soft"],
  ["Muted", "--muted"], ["Rule", "--rule"], ["Accent", "--accent"], ["Accent soft", "--accent-soft"],
  ["Highlight", "--hl"], ["Up", "--up"], ["Down", "--down"], ["Glow", "--glow"],
];

const TABLE = [
  { rank: 1, team: "Galatasaray", p: 17, gd: 24, pts: 43 },
  { rank: 2, team: "Fenerbahçe", p: 17, gd: 21, pts: 40 },
  { rank: 3, team: "Beşiktaş", p: 17, gd: 12, pts: 32 },
  { rank: 4, team: "Trabzonspor", p: 17, gd: 7, pts: 29 },
];

export default function StyleGuidePage() {
  // Seeded from the query string (?theme=terminal&mode=light) so a screenshot
  // sweep can address any combination directly, rather than trying to drive
  // the <select> with synthetic events.
  const [theme, setTheme] = useState<ThemeId>("aurora");
  const [dark, setDark] = useState(true);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("theme");
    if (t && THEMES.some((x) => x.id === t)) setTheme(t as ThemeId);
    const m = q.get("mode");
    if (m === "light" || m === "dark") setDark(m === "dark");
  }, []);

  useEffect(() => { applyThemeDom(theme); }, [theme]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  return (
    <main className="max-w-[1480px] mx-auto px-5 md:px-10 py-6 space-y-5">
      {/* ---- controls ---- */}
      <div className="card !p-3 sticky top-2 z-50">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label">Theme</span>
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as ThemeId)}
            className="chip !px-2 !py-1 bg-transparent"
          >
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>{t.label} · {t.kind}</option>
            ))}
          </select>
          <button onClick={() => setDark((v) => !v)} className="chip">
            {dark ? "Dark" : "Light"}
          </button>
          <span className="ml-auto metalabel">/style · not linked from the app</span>
        </div>
      </div>

      {/* ---- hero / masthead ---- */}
      <section className="space-y-3">
        <h1 className="font-display text-[clamp(2rem,5vw,3.25rem)] leading-[1.02] tracking-tight">
          Good evening, <span className="text-gradient">Yavuz</span>
        </h1>
        <p className="text-ink-soft max-w-[62ch]">
          Every surface in one place. Switch theme and mode above; nothing here fetches
          anything, so what you see is purely the design system.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="chip chip-active">Active chip</button>
          <button className="chip">Chip</button>
          <button className="btn-ghost" aria-label="Ghost"><Plus className="h-4 w-4" /></button>
          <button className="btn-primary">Primary</button>
        </div>
      </section>

      {/* ---- colour ---- */}
      <Card title="Colour tokens" meta="12" collapsible={false}>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {SWATCHES.map(([n, v]) => <Swatch key={v} name={n} varName={v} />)}
        </div>
      </Card>

      {/* ---- type ---- */}
      <Card title="Typography" collapsible={false}>
        <div className="space-y-3">
          <div className="font-display text-4xl leading-tight">Display · the quick brown fox</div>
          <div className="text-xl">Body large · the quick brown fox jumps over the lazy dog</div>
          <div className="text-sm text-ink-soft">Body small · the quick brown fox jumps over the lazy dog</div>
          <div className="font-mono text-[12px] tabular-nums">Mono · 0123456789 · 1,284.50 · 09:41</div>
          <div className="label">Label · uppercase tracking</div>
          <div className="metalabel">Metalabel · the smallest thing we print</div>
        </div>
      </Card>

      {/* ---- card grid, mirroring the dashboard ---- */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        <Card title="Today" status={{ updatedAt: Date.now() - 4 * 60_000 }} className="h-full">
          <ul className="divide-rule">
            {["Standup · 09:30", "Gym · push day", "CPA · FAR module 4"].map((t) => (
              <li key={t} className="flex items-center gap-2.5 py-2 text-sm">
                <Check className="h-3.5 w-3.5 text-accent shrink-0" />
                <span className="flex-1 truncate">{t}</span>
                <span className="metalabel">today</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Süper Lig" status={{ loading: true, updatedAt: Date.now() - 90 * 60_000 }} className="h-full">
          <div className="grid grid-cols-[20px_1fr_28px_28px_28px] gap-x-2 label pb-1 border-b rule-soft">
            <span>#</span><span>Team</span>
            <span className="text-right">P</span><span className="text-right">GD</span><span className="text-right">Pts</span>
          </div>
          <ul className="divide-rule">
            {TABLE.map((r) => (
              <li key={r.rank} className={`grid grid-cols-[20px_1fr_28px_28px_28px] gap-x-2 items-center py-1.5 text-[12px] rounded px-1 ${r.team === "Beşiktaş" ? "bg-hl" : ""}`}>
                <span className={`font-mono tabular-nums text-right ${r.team === "Beşiktaş" ? "text-accent font-bold" : "text-muted"}`}>{r.rank}</span>
                <span className="truncate">{r.team}</span>
                <span className="font-mono tabular-nums text-right text-muted">{r.p}</span>
                <span className="font-mono tabular-nums text-right text-muted">+{r.gd}</span>
                <span className="font-mono tabular-nums text-right font-bold">{r.pts}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="States" status={{ error: true }} className="h-full">
          <div className="space-y-2.5">
            <div className="skeleton h-4 w-3/4" />
            <div className="skeleton h-4 w-1/2" />
            <p className="text-sm text-muted italic">Empty state — nothing scheduled.</p>
            <p className="text-sm" style={{ color: "var(--down)" }}>Error text</p>
            <p className="text-sm" style={{ color: "var(--up)" }}>Success text</p>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-[1px] font-mono text-[9.5px] uppercase tracking-wider bg-[var(--down)] text-on-accent">3 days late</span>
              <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-[1px] font-mono text-[9.5px] uppercase tracking-wider bg-[var(--accent)] text-on-accent">today</span>
              <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-[1px] font-mono text-[9.5px] uppercase tracking-wider bg-[var(--accent-soft)] text-accent">tomorrow</span>
            </div>
          </div>
        </Card>
      </div>

      {/* ---- the real habits card, live against synced prefs ---- */}
      <div className="grid md:grid-cols-3 gap-5">
        <HabitsCard />
        <Card title="Prayer" collapsible={false} className="h-full md:col-span-2">
          <PrayerChecklist />
        </Card>
      </div>

      {/* ---- stat row ---- */}
      <Card title="Figures" collapsible={false}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: Activity, label: "Weight", value: "84.2", unit: "kg", delta: "-0.6" },
            { icon: Flame, label: "Streak", value: "41", unit: "days", delta: "+1" },
            { icon: Trophy, label: "Sessions", value: "12", unit: "this month", delta: "+3" },
            { icon: ArrowUpRight, label: "Portfolio", value: "1,284", unit: "USD", delta: "+2.4%" },
          ].map((s) => (
            <div key={s.label} className="min-w-0">
              <div className="flex items-center gap-1.5 label">
                <s.icon className="h-3 w-3" /> {s.label}
              </div>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-3xl tabular-nums leading-none">{s.value}</span>
                <span className="metalabel">{s.unit}</span>
              </div>
              <div className="font-mono text-[10.5px] mt-1" style={{ color: s.delta.startsWith("-") ? "var(--down)" : "var(--up)" }}>
                {s.delta}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* ---- day ribbon ---- */}
      <div className="space-y-2">
        <div className="label">Day ribbon</div>
        <DayRibbon />
      </div>

      {/* ---- layout editor (the real component, with stand-in cards) ---- */}
      <div className="space-y-3">
        <div className="label">Dashboard grid · drag, reorder, hide</div>
        <DashboardGrid
          blocks={[
            { id: "calendar", label: "Calendar", span: 1, node: <Card title="Calendar" collapsible={false} className="h-full"><p className="text-sm text-ink-soft">span 1</p></Card> },
            { id: "news", label: "News", span: 1, node: <Card title="News" collapsible={false} className="h-full"><p className="text-sm text-ink-soft">span 1</p></Card> },
            { id: "prayer", label: "Prayer", span: 1, node: <Card title="Prayer" collapsible={false} className="h-full"><p className="text-sm text-ink-soft">span 1</p></Card> },
            { id: "tasks", label: "Tasks", span: 3, node: <Card title="Tasks" collapsible={false} className="h-full"><p className="text-sm text-ink-soft">span 3 — full width</p></Card> },
            { id: "watchlist", label: "Watchlist", span: 2, node: <Card title="Watchlist" collapsible={false} className="h-full"><p className="text-sm text-ink-soft">span 2</p></Card> },
            { id: "superlig", label: "Süper Lig", span: 1, node: <Card title="Süper Lig" collapsible={false} className="h-full"><p className="text-sm text-ink-soft">span 1</p></Card> },
          ]}
        />
      </div>

      {/* ---- charts ---- */}
      <Card title="Charts" meta="inline SVG, theme-coloured" collapsible={false}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 items-center">
          <div>
            <div className="label mb-1.5">Sparkline · falling is good</div>
            <div className="flex items-end gap-2">
              <span className="font-display text-2xl tabular-nums leading-none">84.2</span>
              <Sparkline data={[86.1, 85.8, 85.9, 85.2, 84.9, 85.0, 84.5, 84.2]} goodDirection="down" />
            </div>
          </div>
          <div>
            <div className="label mb-1.5">Sparkline · rising is good</div>
            <div className="flex items-end gap-2">
              <span className="font-display text-2xl tabular-nums leading-none">1,284</span>
              <Sparkline data={[1180, 1190, 1172, 1220, 1240, 1232, 1270, 1284]} />
            </div>
          </div>
          <div>
            <div className="label mb-1.5">Rings</div>
            <div className="flex items-center gap-3">
              <ProgressRing value={7} max={10}>
                <span className="font-mono text-[11px] font-bold tabular-nums">70%</span>
              </ProgressRing>
              <ProgressRing value={10} max={10} color="var(--up)" size={44} thickness={4}>
                <Check className="h-4 w-4" style={{ color: "var(--up)" }} />
              </ProgressRing>
            </div>
          </div>
          <div>
            <div className="label mb-1.5">Bars &amp; form</div>
            <div className="space-y-2">
              <MiniBars data={[2, 5, 3, 0, 6, 4, 7]} />
              <FormGuide results={["W", "W", "D", "L", "W"]} />
            </div>
          </div>
        </div>
      </Card>

      {/* ---- forms ---- */}
      <Card title="Inputs" collapsible={false}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block">
            <span className="label">Text</span>
            <input defaultValue="Beşiktaş" className="mt-1 w-full bg-transparent border-b rule px-0 py-1 text-sm focus:outline-none focus:border-[var(--accent)]" />
          </label>
          <label className="block">
            <span className="label">Date</span>
            <input type="date" defaultValue="2026-12-31" className="mt-1 w-full bg-transparent border-b rule px-0 py-1 font-mono text-[12px] focus:outline-none focus:border-[var(--accent)]" />
          </label>
          <div className="flex items-end gap-2">
            <button className="chip inline-flex items-center gap-1"><Plus className="h-3 w-3" /> Add</button>
            <button className="btn-primary">Save</button>
          </div>
        </div>
      </Card>
    </main>
  );
}
