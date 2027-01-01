import { localDateKey } from "@/lib/local-date";

/**
 * Daily history kept small enough to ride along in the synced prefs blob.
 *
 * The prayer checklist deliberately throws away everything older than a week
 * so the blob stays tiny, which is right for its own purposes but leaves
 * nothing to compute a streak from. These helpers keep a parallel, much
 * cheaper record — one number per day — capped at a fixed window. Four months
 * is roughly 2 KB, enough for a heatmap and any streak worth showing, and it
 * self-trims so it can never grow without bound.
 */
export const HISTORY_DAYS = 140;

export type DayHistory = Record<string, number>;

/** Day key `n` days before `from` (0 = `from` itself). */
export function dayKeyBack(n: number, from: Date = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() - n);
  return localDateKey(d);
}

/**
 * Record `value` for `key` and drop anything outside the window. Returns a new
 * object; a zero is stored as an absence so empty days cost nothing.
 */
export function record(history: DayHistory, key: string, value: number): DayHistory {
  const cutoff = dayKeyBack(HISTORY_DAYS - 1);
  const out: DayHistory = {};
  for (const [k, v] of Object.entries(history)) {
    if (k >= cutoff && k !== key && v > 0) out[k] = v;
  }
  if (value > 0) out[key] = value;
  return out;
}

/**
 * How many days in a row, counting back, met `done`.
 *
 * Today is special: an unfinished today is "not yet", not a miss, so the walk
 * starts at yesterday and today only adds to the total. Otherwise the number
 * would read zero every morning, which is the opposite of encouraging.
 */
export function currentStreak(history: DayHistory, done: (v: number) => boolean): number {
  let n = 0;
  if (done(history[dayKeyBack(0)] ?? 0)) n = 1;
  for (let i = 1; i <= HISTORY_DAYS; i++) {
    if (!done(history[dayKeyBack(i)] ?? 0)) break;
    n++;
  }
  return n;
}

/** The longest run inside the window, so a broken streak still shows a target. */
export function bestStreak(history: DayHistory, done: (v: number) => boolean): number {
  let best = 0;
  let run = 0;
  for (let i = HISTORY_DAYS; i >= 0; i--) {
    if (done(history[dayKeyBack(i)] ?? 0)) {
      run++;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  return best;
}

/** Oldest-first list of the last `days` days, for a heatmap or bar strip. */
export function recentDays(history: DayHistory, days: number): { key: string; value: number }[] {
  return Array.from({ length: days }, (_, i) => {
    const key = dayKeyBack(days - 1 - i);
    return { key, value: history[key] ?? 0 };
  });
}
