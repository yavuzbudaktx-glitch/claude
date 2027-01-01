"use client";

import { useState } from "react";
import { Check, Flame, Plus, X } from "lucide-react";

import { Card } from "@/components/Card";
import { Heatmap } from "@/components/charts/Charts";
import { usePref } from "@/components/PrefsProvider";
import { localDateKey } from "@/lib/local-date";
import { currentStreak, bestStreak, recentDays, type DayHistory } from "@/lib/streaks";

interface Habit {
  id: string;
  name: string;
}

const HABITS_KEY = "hub.habits.list";
const LOG_KEY = "hub.habits.log";

/**
 * The log is one array of habit ids per day rather than a history per habit.
 * Same information, far less of it: an untouched habit costs nothing, and the
 * whole thing is a single synced key instead of one per habit — which matters,
 * because every write here is a read-merge-write of the shared prefs blob.
 */
type Log = Record<string, string[]>;

const LOG_DAYS = 140;

function trimLog(log: Log, today: string, ids: string[]): Log {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (LOG_DAYS - 1));
  const floor = localDateKey(cutoff);
  const out: Log = {};
  for (const [k, v] of Object.entries(log)) {
    if (k < floor) continue;
    // Drop ticks for habits that no longer exist, so deleting a habit
    // actually reclaims its space instead of leaving orphans behind.
    const kept = v.filter((id) => ids.includes(id));
    if (kept.length) out[k] = kept;
  }
  if (!out[today]) delete out[today];
  return out;
}

/** Per-habit day history, 1 or 0, in the shape the streak helpers expect. */
function historyFor(log: Log, id: string): DayHistory {
  const h: DayHistory = {};
  for (const [k, v] of Object.entries(log)) if (v.includes(id)) h[k] = 1;
  return h;
}

export function HabitsCard() {
  const today = localDateKey();
  const [habits, setHabits] = usePref<Habit[]>(HABITS_KEY, []);
  const [log, setLog] = usePref<Log>(LOG_KEY, {});
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const todayDone = log[today] ?? [];
  const ids = habits.map((h) => h.id);

  function toggle(id: string) {
    const next = todayDone.includes(id) ? todayDone.filter((x) => x !== id) : [...todayDone, id];
    const base = trimLog(log, today, ids);
    setLog(next.length ? { ...base, [today]: next } : base);
  }

  function add() {
    const name = draft.trim();
    if (!name) return;
    // Date-based id: stable, collision-free, and never reuses the id of a
    // deleted habit, so old ticks can't resurrect against a new one.
    const id = `h${Date.now().toString(36)}`;
    setHabits([...habits, { id, name }]);
    setDraft("");
    setAdding(false);
  }

  function remove(id: string) {
    const left = habits.filter((h) => h.id !== id);
    setHabits(left);
    setLog(trimLog(log, today, left.map((h) => h.id)));
    if (open === id) setOpen(null);
  }

  const doneCount = todayDone.filter((id) => ids.includes(id)).length;

  return (
    <Card
      title="Habits"
      id="habits"
      action={
        <div className="flex items-center gap-2">
          {habits.length > 0 && (
            <span className="metalabel">
              {doneCount}/{habits.length} today
            </span>
          )}
          <button
            onClick={() => setAdding((v) => !v)}
            className="inline-flex items-center justify-center h-5 w-5 rounded-md border border-[var(--rule)] hover:border-[var(--ink-soft)] transition"
            aria-label={adding ? "Cancel" : "Add a habit"}
            title={adding ? "Cancel" : "Add a habit"}
          >
            {adding ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
          </button>
        </div>
      }
    >
      {adding && (
        <div className="flex gap-2 mb-3">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") add();
              if (e.key === "Escape") { setAdding(false); setDraft(""); }
            }}
            placeholder="Read 20 pages"
            className="flex-1 bg-transparent border-b rule px-0 py-1 text-[13px] focus:outline-none focus:border-[var(--ink)]"
          />
          <button
            onClick={add}
            className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted hover:text-accent transition"
          >
            add
          </button>
        </div>
      )}

      {habits.length === 0 ? (
        <p className="text-muted text-[13px] italic">
          Nothing tracked yet. Add something you want to do every day.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {habits.map((h) => {
            const hist = historyFor(log, h.id);
            const done = todayDone.includes(h.id);
            const streak = currentStreak(hist, (v) => v > 0);
            const best = bestStreak(hist, (v) => v > 0);
            const expanded = open === h.id;
            return (
              <li key={h.id}>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => toggle(h.id)}
                    aria-pressed={done}
                    title={done ? `Mark ${h.name} not done today` : `Mark ${h.name} done today`}
                    className={`shrink-0 h-5 w-5 rounded-md border flex items-center justify-center transition ${
                      done ? "border-transparent" : "border-[var(--rule)] hover:border-[var(--ink-soft)]"
                    }`}
                    style={done ? { background: "linear-gradient(135deg, var(--grad-from), var(--grad-via))" } : undefined}
                  >
                    {done && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                  </button>

                  <button
                    onClick={() => setOpen(expanded ? null : h.id)}
                    className="flex-1 min-w-0 text-left"
                    aria-expanded={expanded}
                    title="Show history"
                  >
                    <span className={`text-[13px] truncate block ${done ? "text-muted line-through" : ""}`}>
                      {h.name}
                    </span>
                  </button>

                  {streak > 0 && (
                    <span
                      className="shrink-0 inline-flex items-center gap-1 font-mono text-[10px] text-accent"
                      title={`${streak} day${streak === 1 ? "" : "s"} in a row${best > streak ? ` · best ${best}` : ""}`}
                    >
                      <Flame className="h-3 w-3" />
                      {streak}
                    </span>
                  )}

                  <button
                    onClick={() => remove(h.id)}
                    className="shrink-0 text-muted-2 hover:text-[var(--down)] transition"
                    aria-label={`Remove ${h.name}`}
                    title={`Remove ${h.name}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {expanded && (
                  <div className="mt-2 mb-1 pl-[30px] flex items-end gap-3">
                    <Heatmap
                      days={recentDays(hist, 70)}
                      max={1}
                      cell={8}
                      labelOf={(d) => `${d.key} · ${d.value ? "done" : "missed"}`}
                      title={`${h.name} over the last ten weeks`}
                    />
                    <span className="metalabel">
                      best {best}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Exported so the prayer card can show a streak in the same visual language. */
export function StreakPill({ count, best, title }: { count: number; best: number; title: string }) {
  if (count === 0) return null;
  return (
    <span
      className="inline-flex items-center gap-1 font-mono text-[10px] text-accent"
      title={`${title}${best > count ? ` · best ${best}` : ""}`}
    >
      <Flame className="h-3 w-3" />
      {count}
    </span>
  );
}
