import { favouriteKey, suggestedFavourites } from "./favourite-model";
import type { AddFavourite } from "@/db/repos/settings";

const favourite: AddFavourite = { title: "Coffee", amount: 350, currency: "USD", kind: "expense", categoryId: "food", accountId: "cash" };
const entry = (patch: Partial<AddFavourite & { occurredAt: number; isSplit: boolean }> = {}) => ({ ...favourite, occurredAt: 1, ...patch });

describe("favourite suggestions", () => {
  it("needs three identical entries and keeps accounts and currencies separate", () => {
    expect(suggestedFavourites([entry(), entry(), entry({ currency: "EUR" }), entry({ accountId: "bank" })], [], [])).toEqual([]);
    expect(suggestedFavourites([entry(), entry({ title: " COFFEE " }), entry()], [], [])).toEqual([favourite]);
  });
  it("excludes split entries, pins and dismissed suggestions", () => {
    const entries = [entry(), entry(), entry()];
    expect(suggestedFavourites(entries, [favourite], [])).toEqual([]);
    expect(suggestedFavourites(entries, [], [favouriteKey(favourite)])).toEqual([]);
    expect(suggestedFavourites([entry(), entry(), entry({ isSplit: true })], [], [])).toEqual([]);
  });
  it("ranks frequency before recency", () => {
    const frequent = [entry(), entry(), entry(), entry()];
    const recent = [entry({ title: "Rent", occurredAt: 10 }), entry({ title: "Rent", occurredAt: 11 }), entry({ title: "Rent", occurredAt: 12 })];
    expect(suggestedFavourites([...recent, ...frequent], [], []).map((item) => item.title)).toEqual(["Coffee", "Rent"]);
  });
});
