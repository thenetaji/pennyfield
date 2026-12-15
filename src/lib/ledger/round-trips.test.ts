import { findRoundTrips, foldRoundTrips } from "./round-trips";

const t = (id: string, from: string, to: string, amount: number, dateKey: string) => ({
  id, kind: "transfer", accountId: from, transferAccountId: to, amount, dateKey, title: id, memo: "",
});

describe("round trips", () => {
  it("pairs money that went out and came back, counting a little extra as interest", () => {
    const trips = findRoundTrips([
      t("out", "kotak", "fd", 7_000_000, "2026-12-01"),
      t("other", "kotak", "cash", 300_000, "2026-12-02"),
      t("back", "fd", "kotak", 7_006_300, "2026-12-05"),
    ]);
    expect(trips).toEqual([{ outId: "out", backId: "back", days: 4, extra: 6_300 }]);
  });

  it("leaves one-way moves, different amounts and returns after the window alone", () => {
    expect(
      findRoundTrips([
        t("a", "kotak", "fd", 1_000_000, "2026-01-01"),
        t("b", "fd", "kotak", 500_000, "2026-01-05"),
        t("c", "kotak", "fd", 1_000_000, "2026-02-01"),
        t("d", "fd", "kotak", 1_000_000, "2026-06-01"),
      ]),
    ).toEqual([]);
  });

  it("folds each pair into the outgoing row", () => {
    const rows = foldRoundTrips(
      [t("out", "kotak", "fd", 100, "2026-12-01"), t("back", "fd", "kotak", 100, "2026-12-03")],
      (trip) => ({ title: "Kotak ⇄ FD", memo: `back in ${trip.days} days` }),
    );
    expect(rows.map((r) => [r.id, r.title, r.memo])).toEqual([["out", "Kotak ⇄ FD", "back in 2 days"]]);
  });
});
