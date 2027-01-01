import { dayKeyBack } from "@/lib/streaks";

// Everything finished in the last week is a flower on the verge. Prayers and
// habits are already recorded per day; tasks are not, so they get a small
// per-day count of their own here.
export const GARDEN_KEY = "garden.tasks";
export type TaskCounts = Record<string, number>;

/** Add `delta` to today's count, keeping only the last week. */
export function countTask(c: TaskCounts, delta: number): TaskCounts {
  const today = dayKeyBack(0), from = dayKeyBack(6), out: TaskCounts = {};
  for (const [k, v] of Object.entries(c)) if (k >= from) out[k] = v;
  out[today] = Math.max(0, (out[today] ?? 0) + delta);
  return out;
}

export function flowersFrom(tasks: TaskCounts, prayers: Record<string, string[]>, habits: Record<string, string[]>): number {
  const from = dayKeyBack(6), to = dayKeyBack(0), ok = (k: string) => k >= from && k <= to;
  let n = 0;
  for (const [k, v] of Object.entries(tasks)) if (ok(k)) n += v;
  for (const [k, v] of Object.entries(prayers)) if (ok(k)) n += v.length;
  for (const days of Object.values(habits)) n += days.filter(ok).length;
  return n;
}
