import { create } from "zustand";

type ImportState = {
  books: string[][][][] | null;
  names: string[];
  error: string | null;
  set: (books: string[][][][] | null, names?: string[], error?: string | null) => void;
};

export const useBondImportStore = create<ImportState>((set) => ({
  books: null,
  names: [],
  error: null,
  set: (books, names = [], error = null) => set({ books, names, error }),
}));
