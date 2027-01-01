import { Flame } from "lucide-react";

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
