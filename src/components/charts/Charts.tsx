"use client";

/**
 * Chart primitives — inline SVG, no dependency, theme-aware.
 *
 * Every one of these takes its colour from the theme's CSS variables rather
 * than a prop, so a chart drawn in Terminal is phosphor green and the same
 * chart in Newspaper is ink, with no component-level knowledge of either.
 *
 * They are deliberately small and unlabelled: these sit inside cards that
 * already carry the number in text. The chart's job is to show the SHAPE of
 * the number — rising, flat, streaky — not to replace the figure.
 */

export interface SeriesPoint {
  /** ms timestamp or any monotonically increasing x. */
  x: number;
  y: number;
}

/* ------------------------------------------------------------------ */
/* Sparkline                                                           */
/* ------------------------------------------------------------------ */

/**
 * A trend line with an optional soft fill and a dot on the latest reading.
 *
 * Scaled to the data's own min/max with a 6% breathing margin, because a
 * weight series that moves 84.1 -> 84.6 would be a flat line on an absolute
 * axis, and the half-kilo is the entire point of looking.
 */
export function Sparkline({
  data,
  width = 120,
  height = 34,
  strokeWidth = 1.75,
  fill = true,
  showLast = true,
  /** "up is good" (portfolio) vs "down is good" (weight loss). */
  goodDirection = "up",
  className = "",
  title,
}: {
  data: SeriesPoint[] | number[];
  width?: number;
  height?: number;
  strokeWidth?: number;
  fill?: boolean;
  showLast?: boolean;
  goodDirection?: "up" | "down" | "neutral";
  className?: string;
  title?: string;
}) {
  const pts: SeriesPoint[] = Array.isArray(data) && typeof data[0] === "number"
    ? (data as number[]).map((y, i) => ({ x: i, y }))
    : (data as SeriesPoint[]);

  const clean = pts.filter((p) => p && Number.isFinite(p.y) && Number.isFinite(p.x));
  if (clean.length < 2) {
    return <svg width={width} height={height} className={className} aria-hidden />;
  }

  const xs = clean.map((p) => p.x);
  const ys = clean.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.06 || Math.abs(y1 || 1) * 0.02 || 1;
  y0 -= pad; y1 += pad;

  const sx = (x: number) => (x1 === x0 ? width / 2 : ((x - x0) / (x1 - x0)) * (width - strokeWidth) + strokeWidth / 2);
  const sy = (y: number) => (y1 === y0 ? height / 2 : height - strokeWidth / 2 - ((y - y0) / (y1 - y0)) * (height - strokeWidth));

  const d = clean.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`).join(" ");
  const area = `${d} L${sx(clean[clean.length - 1].x).toFixed(2)},${height} L${sx(clean[0].x).toFixed(2)},${height} Z`;

  const delta = ys[ys.length - 1] - ys[0];
  const stroke =
    goodDirection === "neutral" || delta === 0 ? "var(--accent)"
      : (delta > 0) === (goodDirection === "up") ? "var(--up)" : "var(--down)";

  // Rough path length, so the draw-in animation finishes in one pass rather
  // than guessing a dasharray that is too short (line snaps) or too long
  // (line crawls).
  let len = 0;
  for (let i = 1; i < clean.length; i++) {
    len += Math.hypot(sx(clean[i].x) - sx(clean[i - 1].x), sy(clean[i].y) - sy(clean[i - 1].y));
  }
  const gid = `sg-${Math.round(width)}-${Math.round(height)}-${clean.length}`;

  const last = clean[clean.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible ${className}`}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      {fill && (
        <>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.26" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gid})`} />
        </>
      )}
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-draw"
        style={{ ["--len" as string]: len.toFixed(1) }}
      />
      {showLast && (
        <circle cx={sx(last.x)} cy={sy(last.y)} r={strokeWidth + 0.7} fill={stroke}>
          <animate attributeName="opacity" from="0" to="1" dur="0.3s" begin="1.0s" fill="freeze" />
        </circle>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Progress ring                                                       */
/* ------------------------------------------------------------------ */

/**
 * A ring that fills clockwise from 12 o'clock.
 *
 * `value` may exceed `max` — the ring caps visually at full but the caller
 * can still show "112%", which is the honest reading for a day where you
 * finished more than you planned.
 */
export function ProgressRing({
  value,
  max = 100,
  size = 56,
  thickness = 5,
  children,
  color,
  trackClassName = "",
  className = "",
  title,
}: {
  value: number;
  max?: number;
  size?: number;
  thickness?: number;
  children?: React.ReactNode;
  color?: string;
  trackClassName?: string;
  className?: string;
  title?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const stroke = color ?? "var(--accent)";

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
        {title && <title>{title}</title>}
        <circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none" strokeWidth={thickness}
          className={trackClassName}
          stroke="var(--rule)"
        />
        {/* Rotated so the arc starts at the top rather than at 3 o'clock. */}
        <circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none" stroke={stroke} strokeWidth={thickness} strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset .9s var(--ease-out)" }}
        />
      </svg>
      {children != null && (
        <div className="absolute inset-0 grid place-items-center leading-none">{children}</div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mini bars                                                           */
/* ------------------------------------------------------------------ */

/** A short bar series — "tasks done each of the last 7 days" and the like. */
export function MiniBars({
  data,
  width = 110,
  height = 30,
  gap = 2.5,
  highlightLast = true,
  className = "",
  labels,
  title,
}: {
  data: number[];
  width?: number;
  height?: number;
  gap?: number;
  highlightLast?: boolean;
  className?: string;
  /** Optional per-bar tooltip text, same length as `data`. */
  labels?: string[];
  title?: string;
}) {
  if (!data.length) return <svg width={width} height={height} className={className} aria-hidden />;
  const max = Math.max(...data, 1);
  const bw = (width - gap * (data.length - 1)) / data.length;

  return (
    <svg
      width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className}
      role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      {data.map((v, i) => {
        // Every bar keeps a 2px stub so an empty day is still a visible slot
        // rather than a hole in the series.
        const h = Math.max(2, (v / max) * height);
        const isLast = i === data.length - 1;
        return (
          <rect
            key={i}
            x={i * (bw + gap)}
            y={height - h}
            width={bw}
            height={h}
            rx={Math.min(2, bw / 2)}
            fill={highlightLast && isLast ? "var(--accent)" : "var(--rule)"}
            opacity={highlightLast && isLast ? 1 : 0.85}
            className="animate-grow"
            style={{ animationDelay: `${i * 45}ms`, transformOrigin: `0 ${height}px` }}
          >
            {labels?.[i] && <title>{labels[i]}</title>}
          </rect>
        );
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Form guide                                                          */
/* ------------------------------------------------------------------ */

export type FormResult = "W" | "D" | "L";

/** Last-N results as coloured pips, oldest first — the football convention. */
export function FormGuide({
  results,
  size = 18,
  className = "",
  titles,
}: {
  results: FormResult[];
  size?: number;
  className?: string;
  /** Optional hover text per pip, e.g. "Beşiktaş 2–1 Trabzonspor". */
  titles?: string[];
}) {
  const colour: Record<FormResult, string> = {
    W: "var(--up)",
    D: "var(--muted)",
    L: "var(--down)",
  };
  return (
    <div className={`inline-flex items-center gap-1 ${className}`}>
      {results.map((r, i) => (
        <span
          key={i}
          title={titles?.[i] ?? r}
          className="grid place-items-center rounded-[5px] font-mono font-bold text-on-accent animate-fadeIn"
          style={{
            width: size, height: size,
            fontSize: size * 0.55,
            background: colour[r],
            ["--i" as string]: i,
          }}
        >
          {r}
        </span>
      ))}
    </div>
  );
}

/**
 * A calendar heatmap: one square per day, oldest at the left, laid out in
 * columns of seven so each column is a week and each row a weekday.
 *
 * Days are passed oldest-first and the grid is filled top-to-bottom, which
 * means the first column starts on whatever weekday the window happens to
 * begin. That is deliberate — aligning to real weekdays would need leading
 * blanks and, at this size, a ragged first column reads as noise rather than
 * as information. What the eye is meant to pick up here is density and gaps.
 */
export function Heatmap({
  days,
  max,
  cell = 9,
  gap = 2,
  className = "",
  labelOf,
  title,
}: {
  days: { key: string; value: number }[];
  max: number;
  cell?: number;
  gap?: number;
  className?: string;
  labelOf?: (d: { key: string; value: number }) => string;
  title?: string;
}) {
  const cols = Math.ceil(days.length / 7);
  const w = cols * cell + (cols - 1) * gap;
  const h = 7 * cell + 6 * gap;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      className={className}
      role="img"
      aria-label={title ?? "Daily history"}
      style={{ overflow: "visible" }}
    >
      {title && <title>{title}</title>}
      {days.map((d, i) => {
        const col = Math.floor(i / 7);
        const row = i % 7;
        // A day with nothing recorded still gets a square, just a faint one:
        // the gaps are half the point of a heatmap.
        const ratio = max > 0 ? Math.min(1, d.value / max) : 0;
        return (
          <rect
            key={d.key}
            x={col * (cell + gap)}
            y={row * (cell + gap)}
            width={cell}
            height={cell}
            rx={Math.min(2.5, cell / 3)}
            fill={ratio === 0 ? "var(--rule)" : "var(--accent)"}
            opacity={ratio === 0 ? 0.55 : 0.3 + ratio * 0.7}
          >
            <title>{labelOf ? labelOf(d) : `${d.key} · ${d.value}`}</title>
          </rect>
        );
      })}
    </svg>
  );
}
