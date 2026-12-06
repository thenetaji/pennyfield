/** Money parked somewhere and brought back, e.g. Kotak → an FD → Kotak, shown as one row. */

type Leg = {
  id: string;
  kind: string;
  accountId: string;
  transferAccountId: string | null;
  amount: number;
  dateKey: string;
};

export type RoundTrip = { outId: string; backId: string; days: number; extra: number };

const dayNumber = (key: string) => Date.parse(`${key}T00:00:00Z`) / 86_400_000;

/**
 * Pairs each transfer with the first later transfer back between the same two accounts within
 * `maxDays`, where the return is within `tolerance` of what went out; a little more back is interest.
 */
export function findRoundTrips(
  items: readonly Leg[],
  { maxDays = 60, tolerance = 0.01 }: { maxDays?: number; tolerance?: number } = {},
): RoundTrip[] {
  const transfers = items
    .filter((t) => t.kind === "transfer" && t.transferAccountId)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const used = new Set<string>();
  const trips: RoundTrip[] = [];
  for (const out of transfers) {
    if (used.has(out.id)) continue;
    const back = transfers.find(
      (t) =>
        !used.has(t.id) &&
        t.id !== out.id &&
        t.accountId === out.transferAccountId &&
        t.transferAccountId === out.accountId &&
        t.dateKey >= out.dateKey &&
        dayNumber(t.dateKey) - dayNumber(out.dateKey) <= maxDays &&
        Math.abs(t.amount - out.amount) <= out.amount * tolerance,
    );
    if (!back) continue;
    used.add(out.id);
    used.add(back.id);
    trips.push({
      outId: out.id,
      backId: back.id,
      days: dayNumber(back.dateKey) - dayNumber(out.dateKey),
      extra: back.amount - out.amount,
    });
  }
  return trips;
}

/** Drops the return leg and marks the outgoing leg; the list shows that one row for the pair. */
export function foldRoundTrips<T extends Leg & { title: string; memo: string }>(
  items: readonly T[],
  describe: (trip: RoundTrip, out: T) => { title: string; memo: string },
): T[] {
  const trips = findRoundTrips(items);
  if (trips.length === 0) return [...items];
  const byOut = new Map(trips.map((t) => [t.outId, t]));
  const backs = new Set(trips.map((t) => t.backId));
  return items
    .filter((t) => !backs.has(t.id))
    .map((t) => {
      const trip = byOut.get(t.id);
      return trip ? { ...t, ...describe(trip, t) } : t;
    });
}
