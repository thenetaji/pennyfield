import {
  nextBreakdown,
  tagGroupBy,
  type BreakdownBy,
  type PathStep,
  type SavedView,
} from "@/lib/insights";

import { breakdownLabel, type NamedGroup } from "./breakdown-model";

/** Where the Insights breakdown is: the dimension shown, the taps above it and the second dimension. */
export interface DrillState {
  by: BreakdownBy;
  path: PathStep[];
  splitBy: BreakdownBy | null;
}

/** A tapped row one level down, or null when the row has no level below (its entries open instead). */
export function drillInto(
  state: DrillState,
  slice: { key: string; name: string },
): DrillState | null {
  // A category opens its own screen with the entries; that is the bottom of the path.
  if (state.by === "category") return null;
  const next = nextBreakdown(state.by, slice.key);
  if (next === null || next === "merchant") return null;
  return {
    ...state,
    by: next,
    path: [...state.path, { by: state.by, key: slice.key, name: slice.name }],
    // Splitting by the dimension just drilled into would show one part per row.
    splitBy: state.splitBy === next ? null : state.splitBy,
  };
}

/** Back up to the breadcrumb at `index` (0 is the top: every entry). */
export function backTo(state: DrillState, index: number): DrillState {
  if (index >= state.path.length) return state;
  const step = state.path[index];
  if (!step) return state;
  return { ...state, by: step.by, path: state.path.slice(0, index) };
}

/** "All" then each tapped name: what the breadcrumb shows. */
export function crumbs(path: readonly PathStep[]): string[] {
  return ["All", ...path.map((s) => s.name || "None")];
}

/** Dimensions a list can be split by: side, account and every tag group, except the one it already shows. */
export function splitOptions(
  by: BreakdownBy,
  groups: readonly NamedGroup[],
): BreakdownBy[] {
  const all: BreakdownBy[] = [
    "side",
    "account",
    ...groups.map((g) => tagGroupBy(g.id)),
  ];
  return all.filter((option) => option !== by);
}

/** "Business › Software · by For", or the dimension's label at the top level. */
export function viewName(
  state: DrillState,
  groups: readonly NamedGroup[],
): string {
  const where =
    state.path.length > 0
      ? state.path.map((s) => s.name || "None").join(" › ")
      : breakdownLabel(state.by, groups);
  return state.splitBy
    ? `${where} · by ${breakdownLabel(state.splitBy, groups)}`
    : where;
}

/** Whether the screen is showing exactly this saved view. */
export function showsView(
  view: SavedView,
  state: DrillState,
  kind: SavedView["kind"],
  scope: { accountId?: string | null; tagId?: string | null },
): boolean {
  return (
    view.by === state.by &&
    view.splitBy === state.splitBy &&
    view.kind === kind &&
    view.accountId === (scope.accountId ?? null) &&
    view.tagId === (scope.tagId ?? null) &&
    view.path.length === state.path.length &&
    view.path.every(
      (s, i) => s.by === state.path[i]?.by && s.key === state.path[i]?.key,
    )
  );
}
