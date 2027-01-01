"use client";

import { useCallback } from "react";
import { usePref } from "@/components/PrefsProvider";
import { localDateKey } from "@/lib/local-date";
import { record, type DayHistory } from "@/lib/streaks";

// Which of today's prayers are marked, and how to mark one. Shared by the
// checklist and by the road signs in the Rest Area scene.
export function usePrayers() {
  const today = localDateKey();
  const [doneMap, setDoneMap] = usePref<Record<string, string[]>>("hub.prayers.done", {});
  const [history, setHistory] = usePref<DayHistory>("hub.prayers.history", {});
  const todayDone = doneMap[today] ?? [];

  const toggle = useCallback((id: string) => {
    const was = doneMap[today] ?? [];
    const cur = was.includes(id) ? was.filter((x) => x !== id) : [...was, id];
    // Keep only the last week in the detailed map so the blob stays tiny.
    const trimmed: Record<string, string[]> = {};
    for (const d of Object.keys(doneMap)) {
      if (d >= today || Date.now() - new Date(d).getTime() < 7 * 86400000) trimmed[d] = doneMap[d];
    }
    setDoneMap({ ...trimmed, [today]: cur });
    // Mirror the count into the long, cheap record that streaks read, folding
    // in whatever the week map already knew.
    const merged: DayHistory = { ...history };
    for (const [d, arr] of Object.entries(doneMap)) {
      if (d !== today && !(d in merged) && arr.length) merged[d] = arr.length;
    }
    setHistory(record(merged, today, cur.length));
  }, [doneMap, history, setDoneMap, setHistory, today]);

  return { today, doneMap, history, todayDone, toggle };
}
