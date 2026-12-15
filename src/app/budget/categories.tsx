import { useRouter } from "expo-router";
import * as React from "react";

import { SheetBar, SheetScroll } from "@pennyfield/ui";
import { useCategories } from "@/data/hooks";
import { CategoryGrid } from "@/features/entry/category-grid";
import { useCategoryRequest } from "@/features/budgets/category-store";

/** Category grid sheet for a budget: multi-select, applied live; stays open until Done. */
export default function BudgetCategorySheet() {
  const router = useRouter();
  const request = useCategoryRequest((s) => s.request);
  const close = useCategoryRequest((s) => s.close);
  const categories = useCategories("expense");
  const [selected, setSelected] = React.useState<string[]>(() => [
    ...(request?.selected ?? []),
  ]);

  const toggle = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter((x) => x !== id)
      : [...selected, id];
    setSelected(next);
    request?.onChange(next);
  };
  const done = () => {
    close();
    router.back();
  };

  return (
    <SheetScroll
      header={
        <>
          <SheetBar
            title="Categories"
            right={{ label: "Done", onPress: done, primary: true }}
          />
        </>
      }
      bodyClassName="pb-8"
    >
      <CategoryGrid
        categories={categories}
        selected={selected}
        onToggle={toggle}
      />
    </SheetScroll>
  );
}
