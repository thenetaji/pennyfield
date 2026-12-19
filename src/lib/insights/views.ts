import { isBreakdownBy, type BreakdownBy, type PathStep } from "./breakdown";

/** A breakdown the user pinned to the top of Insights: its path, dimension, split and filters. */
export interface SavedView {
  id: string;
  name: string;
  /** The dimension the list shows. */
  by: BreakdownBy;
  /** Drill-down steps above it, outermost first. */
  path: PathStep[];
  /** The second dimension each row is split by; null for none. */
  splitBy: BreakdownBy | null;
  kind: "both" | "expense" | "income";
  accountId: string | null;
  tagId: string | null;
}

/** Views kept; saving another drops the oldest. */
export const MAX_SAVED_VIEWS = 12;

const isText = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0;

function toStep(value: unknown): PathStep | null {
  if (!value || typeof value !== "object") return null;
  const step = value as Record<string, unknown>;
  if (!isBreakdownBy(step.by) || typeof step.key !== "string") return null;
  return {
    by: step.by,
    key: step.key,
    name: typeof step.name === "string" ? step.name : "",
  };
}

function toView(value: unknown): SavedView | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!isText(v.id) || typeof v.name !== "string" || v.name.trim() === "")
    return null;
  if (!isBreakdownBy(v.by)) return null;
  const path = Array.isArray(v.path) ? v.path.map(toStep) : [];
  // A view with a step this build cannot read would open somewhere else; drop it whole.
  if (path.some((step) => step === null)) return null;
  return {
    id: v.id,
    name: v.name.trim(),
    by: v.by,
    path: path as PathStep[],
    splitBy: isBreakdownBy(v.splitBy) ? v.splitBy : null,
    kind: v.kind === "expense" || v.kind === "income" ? v.kind : "both",
    accountId: isText(v.accountId) ? v.accountId : null,
    tagId: isText(v.tagId) ? v.tagId : null,
  };
}

/** Stored views as this build understands them: malformed entries and repeated ids are dropped. */
export function normalizeSavedViews(value: unknown): SavedView[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: SavedView[] = [];
  for (const item of value) {
    const view = toView(item);
    if (!view || seen.has(view.id)) continue;
    seen.add(view.id);
    out.push(view);
  }
  return out.slice(-MAX_SAVED_VIEWS);
}

/** The list with `view` added at the end, keeping at most `MAX_SAVED_VIEWS`. */
export function addSavedView(
  views: readonly SavedView[],
  view: SavedView,
): SavedView[] {
  return [...views.filter((v) => v.id !== view.id), view].slice(
    -MAX_SAVED_VIEWS,
  );
}

export function removeSavedView(
  views: readonly SavedView[],
  id: string,
): SavedView[] {
  return views.filter((v) => v.id !== id);
}

/**
 * Whether a view still points at things that exist: every tag-group dimension and tag filter it uses.
 * Views whose group or tag was deleted are hidden rather than opening an empty list.
 */
export function viewIsAvailable(
  view: SavedView,
  groupIds: ReadonlySet<string>,
  tagIds: ReadonlySet<string>,
): boolean {
  const dims = [view.by, view.splitBy, ...view.path.map((s) => s.by)];
  const groupsOk = dims.every(
    (d) => d === null || !d.startsWith("tg:") || groupIds.has(d.slice(3)),
  );
  return groupsOk && (view.tagId === null || tagIds.has(view.tagId));
}
