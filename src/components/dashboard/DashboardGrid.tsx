"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, GripVertical, LayoutGrid, RotateCcw } from "lucide-react";
import { usePref } from "@/components/PrefsProvider";
import { DASHBOARD_HIDDEN_KEY, DASHBOARD_ORDER_KEY } from "@/lib/dashboard-blocks";

/**
 * The dashboard's layout engine.
 *
 * The order and visibility of every card live in one synced preference each,
 * so rearranging on the desktop shows up on the phone. Two rules make that
 * safe across versions of the app:
 *
 *   · the stored order is a FILTER over the blocks the code ships, never the
 *     source of truth for what exists. A block added in a later release is
 *     appended rather than lost, and a block that no longer exists is
 *     dropped rather than rendered as a hole.
 *   · hidden is stored as a list of ids that are OFF. A new block is
 *     therefore visible by default, which is what you want for something the
 *     user has never seen.
 */

export interface DashboardBlock {
  id: string;
  /** Shown in the layout editor and the command palette. */
  label: string;
  /** Columns to occupy in the 3-column desktop grid. */
  span: 1 | 2 | 3;
  node: ReactNode;
}

/** Reconcile the saved order with the blocks this build actually ships. */
export function resolveOrder(blocks: DashboardBlock[], saved: string[]): string[] {
  const known = new Set(blocks.map((b) => b.id));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of saved) {
    if (known.has(id) && !seen.has(id)) { out.push(id); seen.add(id); }
  }
  for (const b of blocks) if (!seen.has(b.id)) out.push(b.id);
  return out;
}

export function DashboardGrid({ blocks }: { blocks: DashboardBlock[] }) {
  const [savedOrder, setSavedOrder] = usePref<string[]>(DASHBOARD_ORDER_KEY, []);
  const [hidden, setHidden] = usePref<string[]>(DASHBOARD_HIDDEN_KEY, []);
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  // Where the dragged block would land relative to the block under the
  // cursor. Without this the drop always lands "before", which makes moving
  // a card to the very end impossible.
  const after = useRef(false);

  const order = useMemo(() => resolveOrder(blocks, savedOrder), [blocks, savedOrder]);
  const byId = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks]);
  const isHidden = useCallback((id: string) => hidden.includes(id), [hidden]);

  const visible = order.filter((id) => byId.has(id) && !isHidden(id));
  const hiddenBlocks = order.filter((id) => byId.has(id) && isHidden(id));

  const move = useCallback((id: string, delta: number) => {
    const next = [...order];
    const i = next.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setSavedOrder(next);
  }, [order, setSavedOrder]);

  const drop = useCallback((targetId: string) => {
    if (!dragId || dragId === targetId) { setDragId(null); setOverId(null); return; }
    const next = order.filter((x) => x !== dragId);
    const at = next.indexOf(targetId);
    next.splice(at + (after.current ? 1 : 0), 0, dragId);
    setSavedOrder(next);
    setDragId(null);
    setOverId(null);
  }, [dragId, order, setSavedOrder]);

  const toggleHidden = useCallback((id: string) => {
    setHidden(isHidden(id) ? hidden.filter((x) => x !== id) : [...hidden, id]);
  }, [hidden, isHidden, setHidden]);

  return (
    <>
      <div className="flex items-center justify-end gap-2 -mb-1">
        {editing && (
          <button
            onClick={() => { setSavedOrder([]); setHidden([]); }}
            className="chip inline-flex items-center gap-1.5"
            title="Put every card back in its original place and unhide all"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        )}
        <button
          onClick={() => setEditing((v) => !v)}
          className={`chip inline-flex items-center gap-1.5 ${editing ? "chip-active" : ""}`}
          title={editing ? "Done rearranging" : "Rearrange or hide cards"}
        >
          {editing ? <><Check className="h-3 w-3" /> Done</> : <><LayoutGrid className="h-3 w-3" /> Edit layout</>}
        </button>
      </div>

      <div
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch"
        data-editing={editing || undefined}
      >
        {visible.map((id, i) => {
          const b = byId.get(id)!;
          return (
            <div
              key={id}
              id={`sec-${id}`}
              style={{ ["--i" as string]: i }}
              className={[
                // The card is stretched to fill the row, but the editor
                // toolbar must NOT be — it is an absolutely positioned
                // overlay, and `[&>*]:h-full` would blow it up to the full
                // height of the card.
                "scroll-mt-20 min-w-0 [&>*:not(.db-tools)]:h-full relative",
                b.span === 3 ? "lg:col-span-3 md:col-span-2" : b.span === 2 ? "lg:col-span-2 md:col-span-2" : "",
                editing ? "db-editing" : "",
                dragId === id ? "db-dragging" : "",
                overId === id ? (after.current ? "db-over-after" : "db-over-before") : "",
              ].join(" ")}
              draggable={editing}
              onDragStart={(e) => {
                setDragId(id);
                e.dataTransfer.effectAllowed = "move";
                // Firefox refuses to start a drag without payload.
                e.dataTransfer.setData("text/plain", id);
              }}
              onDragEnd={() => { setDragId(null); setOverId(null); }}
              onDragOver={(e) => {
                if (!editing || !dragId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                const r = e.currentTarget.getBoundingClientRect();
                after.current = e.clientX > r.left + r.width / 2;
                setOverId(id);
              }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                setOverId((cur) => (cur === id ? null : cur));
              }}
              onDrop={(e) => { e.preventDefault(); drop(id); }}
            >
              {editing && (
                <div className="db-tools">
                  <span className="db-grip" title="Drag to move"><GripVertical className="h-3.5 w-3.5" /></span>
                  <span className="db-name">{b.label}</span>
                  <button onClick={() => move(id, -1)} title="Move earlier" aria-label={`Move ${b.label} earlier`}><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button onClick={() => move(id, 1)} title="Move later" aria-label={`Move ${b.label} later`}><ArrowDown className="h-3.5 w-3.5" /></button>
                  <button onClick={() => toggleHidden(id)} title="Hide this card" aria-label={`Hide ${b.label}`}><EyeOff className="h-3.5 w-3.5" /></button>
                </div>
              )}
              {b.node}
            </div>
          );
        })}
      </div>

      {editing && hiddenBlocks.length > 0 && (
        <div className="card !py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="label">Hidden</span>
            {hiddenBlocks.map((id) => (
              <button
                key={id}
                onClick={() => toggleHidden(id)}
                className="chip inline-flex items-center gap-1.5"
                title="Show this card again"
              >
                <Eye className="h-3 w-3" /> {byId.get(id)!.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
