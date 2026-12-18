import { useLocalSearchParams } from "expo-router";

import { PayoutForm } from "@/features/investments/payout-form";

export default function Payout() {
  const { id, payoutId, kind, dueDate } = useLocalSearchParams<{
    id: string;
    payoutId?: string;
    kind?: string;
    dueDate?: string;
  }>();
  return <PayoutForm investmentId={id} payoutId={payoutId} dueDate={dueDate}
    startKind={kind === "sale" || kind === "interest" || kind === "principal" || kind === "maturity" ? kind : undefined} />;
}
