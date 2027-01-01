"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent, type KeyboardEvent } from "react";
import useSWR from "swr";
import { useDay } from "@/lib/use-day";
import { usePrayers } from "@/lib/use-prayers";
import { useThemeId } from "@/lib/use-theme-id";
import { usePref, usePrefsLoaded } from "@/components/PrefsProvider";
import { GARDEN_KEY, flowersFrom, type TaskCounts } from "@/lib/garden";
import type { RoadSign, Weather, World, WorldData } from "./world";

// The dashboard's hero in the Rest Area theme. The scene draws everything; this
// component feeds it today's data and lays real, focusable controls over the
// things in it you can touch.

interface WeatherResp { current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number; cloud_cover?: number } }
const json = (u: string) => fetch(u).then((r) => r.json());

const clock = (min: number) => {
  const t = ((Math.floor(min) % 1440) + 1440) % 1440, h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(t % 60).padStart(2, "0")}`;
};
const ampm = (min: number) => `${clock(min)} ${((min % 1440) + 1440) % 1440 < 720 ? "AM" : "PM"}`;
const away = (m: number) => (m < 1 ? "now" : m < 60 ? `${Math.round(m)} min` : m % 60 < 1 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, "0")}`);

function readWeather(c: WeatherResp["current"]): Weather {
  const code = c?.weather_code ?? 0, wind = c?.wind_speed_10m ?? 6;
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86 ? 1 : 0;
  const rain = code >= 95 ? 1 : (code >= 61 && code <= 67) || (code >= 80 && code <= 82) ? 0.65 : code >= 51 && code <= 57 ? 0.25 : 0;
  const cloud = rain || snow ? 0.9 : code === 3 ? 0.75 : code === 45 || code === 48 ? 0.8 : code === 2 ? 0.35 : code === 1 ? 0.15 : 0;
  return { cloud, rain, snow, wind, fog: code === 45 || code === 48 ? 1 : 0 };
}

export function RoadHero({ name }: { name?: string }) {
  const theme = useThemeId();
  if (theme !== "restarea") return null;
  return <Scene name={name} />;
}

function Scene({ name }: { name?: string }) {
  const day = useDay();
  const { city, nowMin, prayers, events, tomorrow, winStart, winEnd, sunrise, sunset, ready } = day;
  const { doneMap, todayDone, toggle } = usePrayers();
  const [habits] = usePref<Record<string, string[]>>("habits", {});
  const [taskCounts] = usePref<TaskCounts>(GARDEN_KEY, {});
  const loaded = usePrefsLoaded();
  const { data: wx } = useSWR<WeatherResp>(
    `/api/weather?lat=${city.lat}&lon=${city.lon}&tz=${encodeURIComponent(city.timezone)}`, json,
    { refreshInterval: 600_000, keepPreviousData: true },
  );

  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const [up, setUp] = useState(false);
  const [shown, setShown] = useState(false);
  const [purr, setPurr] = useState(0);

  const greeting = nowMin == null ? "Hello" : nowMin < 300 ? "Good night" : nowMin < 720 ? "Good morning" : nowMin < 1080 ? "Good afternoon" : "Good evening";
  const heading = name ? `${greeting}, ${name}` : greeting;

  const signs = useMemo<RoadSign[]>(() => [
    ...prayers.map((p) => ({ key: p.id, at: p.at, title: p.id, time: clock(p.at), kind: "prayer" as const, done: todayDone.includes(p.id) })),
    ...events.map((e) => ({ key: `e-${e.id}`, at: e.from, to: e.to, title: e.label, time: clock(e.from), kind: "event" as const })),
  ], [prayers, events, todayDone]);

  // The guide sign: the next three things down the road.
  const rows = useMemo(() => {
    if (nowMin == null) return [];
    const list: { at: number; label: string; value: string }[] = [];
    for (const e of events) {
      if (e.to > nowMin && e.from <= nowMin) list.push({ at: nowMin, label: e.label, value: `${away(e.to - nowMin)} left` });
      else if (e.from > nowMin) list.push({ at: e.from, label: e.label, value: away(e.from - nowMin) });
    }
    for (const p of prayers) if (p.at > nowMin) list.push({ at: p.at, label: p.id, value: away(p.at - nowMin) });
    if (list.length < 3 && prayers[0]) list.push({ at: prayers[0].at + 1440, label: "Fajr", value: away(prayers[0].at + 1440 - nowMin) });
    if (list.length < 3) for (const e of tomorrow) list.push({ at: e.from + 1440, label: e.label, value: away(e.from + 1440 - nowMin) });
    if (list.length < 3 && Number.isFinite(sunrise)) list.push({ at: sunrise + 1440, label: "Sunrise", value: away(sunrise + 1440 - nowMin) });
    return list.sort((a, b) => a.at - b.at).slice(0, 3);
  }, [events, prayers, tomorrow, sunrise, nowMin]);

  const data = useMemo<WorldData | null>(() => {
    if (nowMin == null || !ready || !loaded) return null;
    const d = new Date(), part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", { ...o, timeZone: city.timezone });
    return {
      start: winStart, end: winEnd, now: nowMin,
      sunrise: Number.isFinite(sunrise) ? sunrise : 390, sunset: Number.isFinite(sunset) ? sunset : 1110,
      signs, heading, rows, tab: part({ weekday: "short", day: "numeric", month: "short" }),
      weather: readWeather(wx?.current), month: Number(part({ month: "numeric" })) - 1, city: city.name,
      flowers: flowersFrom(taskCounts, doneMap, habits),
    };
  }, [nowMin, ready, loaded, winStart, winEnd, sunrise, sunset, signs, heading, rows, wx, city, taskCounts, doneMap, habits]);

  // Build the world once. If WebGL is not there, the classic header comes back.
  useEffect(() => {
    let gone = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    (async () => {
      try {
        const { World } = await import("./world");
        if (gone || !canvas.current) return;
        const w = new World(canvas.current, reduced);
        world.current = w;
        w.onTime = (t, moving) => {
          const b = bubble.current; if (!b) return;
          b.textContent = ampm(t); b.parentElement!.dataset.moving = moving ? "" : "no";
        };
        await w.load();
        if (!gone) setUp(true);
      } catch { document.documentElement.setAttribute("data-road", "off"); }
    })();
    return () => { gone = true; world.current?.dispose(); world.current = null; document.documentElement.removeAttribute("data-road"); };
  }, []);

  const began = useRef(false);
  useEffect(() => {
    const w = world.current;
    if (!up || !w || !data) return;
    w.data = data;
    if (began.current) return;
    began.current = true;
    // The drive in: once per visit, not on every trip back to this page.
    let seen = false;
    try { seen = !!sessionStorage.getItem("road.seen"); sessionStorage.setItem("road.seen", "1"); } catch {}
    if (seen) w.jump(); else w.play(Math.min(data.start + 20, data.now), Math.min(3.6, 1.2 + (data.now - data.start) / 260));
    setShown(true);
  }, [up, data]);

  const bind = (k: string) => (el: HTMLElement | null) => { const a = world.current?.anchors; if (!a) return; if (el) a.set(k, el); else a.delete(k); };

  /* ---------- drag the day ---------- */
  const drag = useRef(false);
  const keyT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const at = (e: PointerEvent) => world.current?.minuteAt(e.clientX - e.currentTarget.getBoundingClientRect().left) ?? 0;
  const down = (e: PointerEvent<HTMLDivElement>) => { if (e.button) return; drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); world.current?.scrub(at(e)); };
  const move = (e: PointerEvent<HTMLDivElement>) => { if (drag.current) world.current?.scrub(at(e)); };
  const end = () => { if (!drag.current) return; drag.current = false; world.current?.scrub(null); };
  const keys = (e: KeyboardEvent) => {
    const w = world.current, step = e.shiftKey ? 60 : 15; if (!w) return;
    const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? step : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -step : 0;
    if (!d) { if (e.key === "Escape") w.scrub(null); return; }
    e.preventDefault(); w.scrub(Math.round((w.minute + d) / 5) * 5);
    if (keyT.current) clearTimeout(keyT.current); keyT.current = setTimeout(() => w.scrub(null), 2200);
  };
  useEffect(() => () => { if (keyT.current) clearTimeout(keyT.current); }, []);

  return (
    <div className="road" data-shown={shown || undefined}>
      <h1 className="sr-only">{heading}</h1>
      <ul className="sr-only" aria-label="Coming up">{rows.map((r) => <li key={r.label + r.at}>{r.label}: {r.value}</li>)}</ul>
      <canvas ref={canvas} className="road-canvas" aria-hidden />
      <div
        className="road-drag" role="slider" tabIndex={0} aria-label="Time of day. Drag to look around the day."
        aria-valuemin={winStart} aria-valuemax={winEnd} aria-valuenow={nowMin ?? winStart} aria-valuetext={nowMin == null ? "" : ampm(nowMin)}
        onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onKeyDown={keys}
      />
      {up && (
        <div className="road-pins">
          <span ref={bind("car")} className="road-pin"><span className="road-time" data-moving="no" aria-hidden><span ref={bubble} /></span></span>
          {signs.filter((s) => s.kind === "prayer").map((s) => (
            <span key={s.key} ref={bind(s.key)} className="road-pin">
              <button className="road-sign" aria-pressed={s.done} onClick={() => toggle(s.key)} title={s.done ? `${s.title}: prayed. Click to undo.` : `Mark ${s.title} prayed`} aria-label={`${s.title}, ${s.time}`} />
            </span>
          ))}
          <span ref={bind("cat")} className="road-pin">
            <button className="road-cat" aria-label="Pet the cat" onClick={() => { world.current?.petCat(); setPurr((n) => n + 1); }} />
            {purr > 0 && <span key={purr} className="road-purr" aria-hidden>{["mrrp", "purr", "prrrp"][purr % 3]}</span>}
          </span>
        </div>
      )}
    </div>
  );
}
