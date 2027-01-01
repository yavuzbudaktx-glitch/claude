/**
 * The dashboard's card inventory.
 *
 * Kept apart from the page so that anything which needs to TALK about a card
 * — the command palette's "hide Süper Lig", the layout editor's tray — can
 * do it without importing the card components themselves. The page is still
 * the only place that decides what each id renders.
 */

export interface BlockMeta {
  id: string;
  label: string;
  /** Columns to occupy in the 3-column desktop grid. */
  span: 1 | 2 | 3;
}

export const DASHBOARD_ORDER_KEY = "ui.dashboard.order";
export const DASHBOARD_HIDDEN_KEY = "ui.dashboard.hidden";
export const DENSITY_KEY = "ui.density";

export type Density = "comfortable" | "compact";

/** Default order. A user's saved order overrides it; see DashboardGrid. */
export const DASHBOARD_BLOCKS: BlockMeta[] = [
  { id: "calendar",  label: "Calendar",  span: 1 },
  { id: "news",      label: "News",      span: 1 },
  { id: "prayer",    label: "Prayer",    span: 1 },
  { id: "habits",    label: "Habits",    span: 1 },
  { id: "tasks",     label: "Tasks",     span: 3 },
  // Body sits above the watchlist / Süper Lig row — it gets used far more
  // often than either, so it earns the higher position.
  { id: "body",      label: "Body",      span: 3 },
  { id: "watchlist", label: "Watchlist", span: 2 },
  { id: "superlig",  label: "Süper Lig", span: 1 },
  { id: "ufc",       label: "UFC",       span: 3 },
];
