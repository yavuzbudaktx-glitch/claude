"use client";

import { useMemo } from "react";
import { useDay } from "@/lib/use-day";

/**
 * The day as one strip.
 *
 * Reading "what is next" off this dashboard used to mean checking the prayer
 * card, then the calendar card, then doing the arithmetic yourself. The
 * ribbon puts the whole day on a single axis — prayers, meetings, daylight —
 * with a marker on now, so the answer is a glance instead of a comparison.
 *
 * It fetches the same Aladhan URL the prayer card uses, so SWR serves both
 * from one request rather than doubling the traffic.
 */

function fmtMin(total: number): string {
  const h = Math.floor(((total % 1440) + 1440) % 1440 / 60);
  const m = Math.round(((total % 60) + 60) % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function fmtGap(mins: number): string {
  if (mins < 1) return "now";
  if (mins < 60) return `${Math.round(mins)}m`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}

interface Marker { at: number; label: string; kind: "prayer" | "sun" }
interface Block { from: number; to: number; label: string; allDay: boolean }

export function DayRibbon() {
  const { nowMin, prayers, events, winStart, winEnd, sunrise, sunset } = useDay();
  const markers: Marker[] = useMemo(() => prayers.map((p) => ({ at: p.at, label: p.id, kind: "prayer" })), [prayers]);
  const blocks: Block[] = useMemo(() => events.map((e) => ({ ...e, allDay: false })), [events]);

  const span = Math.max(60, winEnd - winStart);
  const pct = (m: number) => ((m - winStart) / span) * 100;
  const inWindow = (m: number) => m >= winStart && m <= winEnd;

  // What's next: the soonest prayer or meeting still ahead of now.
  const next = useMemo(() => {
    if (nowMin == null) return null;
    const cands: Array<{ at: number; label: string }> = [
      ...markers.filter((m) => m.at > nowMin).map((m) => ({ at: m.at, label: m.label })),
      ...blocks.filter((b) => b.from > nowMin).map((b) => ({ at: b.from, label: b.label })),
    ].sort((a, b) => a.at - b.at);
    return cands[0] ?? null;
  }, [markers, blocks, nowMin]);

  const current = useMemo(
    () => (nowMin == null ? null : blocks.find((b) => nowMin >= b.from && nowMin < b.to) ?? null),
    [blocks, nowMin],
  );

  const hourTicks = useMemo(() => {
    const out: number[] = [];
    // Thin the gridlines out on a long day so the labels never collide.
    const step = span > 13 * 60 ? 180 : span > 8 * 60 ? 120 : 60;
    for (let m = Math.ceil(winStart / step) * step; m <= winEnd; m += step) out.push(m);
    return out;
  }, [winStart, winEnd, span]);

  return (
    <div className="ribbon" aria-label="Today at a glance">
      <div className="flex items-baseline gap-2 mb-2 min-w-0">
        {current ? (
          <>
            <span className="label shrink-0" style={{ color: "var(--accent)" }}>Now</span>
            <span className="text-[13px] font-semibold truncate">{current.label}</span>
            <span className="metalabel shrink-0">till {fmtMin(current.to)}</span>
          </>
        ) : (
          <>
            <span className="label shrink-0">Next</span>
            {next && nowMin != null ? (
              <>
                <span className="text-[13px] font-semibold truncate">{next.label}</span>
                <span className="metalabel shrink-0">
                  in {fmtGap(next.at - nowMin)} · {fmtMin(next.at)}
                </span>
              </>
            ) : (
              <span className="text-[13px] text-muted">nothing left today</span>
            )}
          </>
        )}
        <span className="ml-auto metalabel shrink-0 hidden sm:inline">
          {fmtMin(winStart)} – {fmtMin(winEnd)}
        </span>
      </div>

      <div className="ribbon-track">
        {/* Night shading either side of daylight. */}
        {Number.isFinite(sunrise) && sunrise > winStart && (
          <div className="ribbon-night" style={{ left: 0, width: `${Math.max(0, pct(sunrise))}%` }} title={`Sunrise ${fmtMin(sunrise)}`} />
        )}
        {Number.isFinite(sunset) && sunset < winEnd && (
          <div className="ribbon-night" style={{ left: `${pct(sunset)}%`, right: 0 }} title={`Sunset ${fmtMin(sunset)}`} />
        )}

        {hourTicks.map((m) => (
          <div key={m} className="ribbon-tick" style={{ left: `${pct(m)}%` }}>
            <span className="ribbon-tick-label">{fmtMin(m)}</span>
          </div>
        ))}

        {blocks.filter((b) => b.to > winStart && b.from < winEnd).map((b, i) => {
          const left = pct(Math.max(b.from, winStart));
          const width = Math.max(1.2, pct(Math.min(b.to, winEnd)) - left);
          // A 15-minute meeting on a 15-hour axis is about 1.5% wide. Showing
          // a label there just renders its first letter, which reads as a
          // bug; below the threshold the block is a bar and the full text
          // lives in the tooltip.
          const roomForLabel = width >= 5;
          return (
            <div
              key={`${b.from}-${i}`}
              className="ribbon-block"
              style={{ left: `${left}%`, width: `${width}%` }}
              title={`${b.label} · ${fmtMin(b.from)}–${fmtMin(b.to)}`}
            >
              {roomForLabel && <span className="truncate">{b.label}</span>}
            </div>
          );
        })}

        {markers.filter((m) => inWindow(m.at)).map((m) => (
          <div key={m.label} className="ribbon-marker" style={{ left: `${pct(m.at)}%` }} title={`${m.label} ${fmtMin(m.at)}`}>
            <span className="ribbon-marker-label">{m.label}</span>
          </div>
        ))}

        {nowMin != null && inWindow(nowMin) && (
          <div className="ribbon-now" style={{ left: `${pct(nowMin)}%` }} title={`Now ${fmtMin(nowMin)}`}>
            <span className="ribbon-now-dot" />
          </div>
        )}
      </div>
    </div>
  );
}
