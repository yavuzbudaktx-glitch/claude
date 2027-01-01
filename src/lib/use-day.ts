"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import type { CalendarEvent } from "@/lib/google/calendar";
import { useCity, clockPartsInTz, cityDateDDMMYYYY } from "@/lib/use-city";

// Today on one axis: the five prayers, sunrise and sunset, and timed calendar
// events, all in minutes since local midnight for the selected city. Shared by
// the day ribbon and the Rest Area scene so they can never disagree.

export const PRAYER_IDS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;
export type PrayerId = (typeof PRAYER_IDS)[number];

export interface PrayerMark { at: number; id: PrayerId }
export interface EventBlock { id: string; from: number; to: number; label: string }

interface AladhanResp { data?: { timings?: Record<string, string> } }
interface CalResp { events?: CalendarEvent[] }

const json = (u: string) => fetch(u).then((r) => r.json());

/** "13:24" or "13:24 (CDT)" → minutes since midnight. NaN when unparseable. */
export function hhmmToMin(raw: string | undefined): number {
  const m = raw?.match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

export function useDay() {
  const { city } = useCity();
  // `null` until the first client tick so server HTML and first render agree.
  const [nowMin, setNowMin] = useState<number | null>(null);
  useEffect(() => {
    const read = () => {
      const { h, m } = clockPartsInTz(new Date(), city.timezone);
      setNowMin(h * 60 + m);
    };
    read();
    const t = setInterval(read, 15_000);
    return () => clearInterval(t);
  }, [city.timezone]);

  const dateStr = cityDateDDMMYYYY(city.timezone);
  const { data: pray } = useSWR<AladhanResp>(
    `https://api.aladhan.com/v1/timings/${dateStr}?latitude=${city.lat}&longitude=${city.lon}&method=2`,
    json,
    { revalidateOnFocus: false, dedupingInterval: 60 * 60 * 1000 },
  );
  const { data: cal } = useSWR<CalResp>("/api/calendar", json, {
    refreshInterval: 5 * 60 * 1000, keepPreviousData: true,
  });
  const timings = pray?.data?.timings;

  const prayers = useMemo<PrayerMark[]>(() => {
    if (!timings) return [];
    return PRAYER_IDS.map((id) => ({ id, at: hhmmToMin(timings[id]) }))
      .filter((p) => Number.isFinite(p.at))
      .sort((a, b) => a.at - b.at);
  }, [timings]);

  const { events, tomorrow } = useMemo(() => {
    const today = cityDateDDMMYYYY(city.timezone);
    const next = cityDateDDMMYYYY(city.timezone, new Date(Date.now() + 86_400_000));
    const events: EventBlock[] = [];
    const tomorrow: EventBlock[] = [];
    for (const e of cal?.events ?? []) {
      if (e.allDay) continue;
      const s = new Date(e.start);
      const en = new Date(e.end);
      if (Number.isNaN(s.getTime())) continue;
      const day = cityDateDDMMYYYY(city.timezone, s);
      if (day !== today && day !== next) continue;
      const a = clockPartsInTz(s, city.timezone);
      const b = Number.isNaN(en.getTime()) ? null : clockPartsInTz(en, city.timezone);
      const from = a.h * 60 + a.m;
      // Past midnight clamps to the end of today instead of wrapping round.
      let to = b ? b.h * 60 + b.m : from + 30;
      if (to <= from) to = Math.min(1440, from + 30);
      (day === today ? events : tomorrow).push({ id: e.id, from, to, label: e.summary || "Busy" });
    }
    const by = (x: EventBlock, y: EventBlock) => x.from - y.from;
    return { events: events.sort(by), tomorrow: tomorrow.sort(by) };
  }, [cal, city.timezone]);

  // Always wide enough to hold now, every prayer and every event.
  const [winStart, winEnd] = useMemo(() => {
    const lo: number[] = [], hi: number[] = [];
    if (prayers.length) { lo.push(prayers[0].at - 45); hi.push(prayers[prayers.length - 1].at + 45); }
    for (const b of events) { lo.push(b.from - 30); hi.push(b.to + 30); }
    if (nowMin != null) { lo.push(nowMin - 30); hi.push(nowMin + 60); }
    if (!lo.length) return [5 * 60, 23 * 60];
    return [
      Math.max(0, Math.floor(Math.min(...lo) / 60) * 60),
      Math.min(1440, Math.ceil(Math.max(...hi) / 60) * 60),
    ];
  }, [prayers, events, nowMin]);

  const sunrise = hhmmToMin(timings?.Sunrise);
  const sunset = hhmmToMin(timings?.Sunset);

  return { city, nowMin, prayers, events, tomorrow, winStart, winEnd, sunrise, sunset, ready: !!timings };
}
