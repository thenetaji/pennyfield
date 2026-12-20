import { create } from "zustand";

import type { InvestmentType } from "@/db/schema";

import type { HoldingSort } from "./holdings";

type HoldingsState = {
  /** The search field is open (toggled from the header). */
  searching: boolean;
  query: string;
  sort: HoldingSort;
  types: InvestmentType[];
  platform: string | null;
  setSearching: (on: boolean) => void;
  setQuery: (query: string) => void;
  setSort: (sort: HoldingSort) => void;
  toggleType: (type: InvestmentType) => void;
  setPlatform: (platform: string | null) => void;
  clear: () => void;
};

/** Investments page view state; outside the screen so the tab header's search button can reach it. */
export const useHoldingsView = create<HoldingsState>((set) => ({
  searching: false,
  query: "",
  sort: "maturity",
  types: [],
  platform: null,
  setSearching: (searching) => set(searching ? { searching } : { searching, query: "" }),
  setQuery: (query) => set({ query }),
  setSort: (sort) => set({ sort }),
  toggleType: (type) =>
    set((s) => ({
      types: s.types.includes(type) ? s.types.filter((t) => t !== type) : [...s.types, type],
    })),
  setPlatform: (platform) => set({ platform }),
  clear: () => set({ query: "", types: [], platform: null }),
}));
