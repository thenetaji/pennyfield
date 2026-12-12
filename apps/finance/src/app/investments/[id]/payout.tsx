import { useLocalSearchParams } from "expo-router";

import { PayoutForm } from "@/features/investments/payout-form";

export default function Payout() {
  const { id, payoutId, kind } = useLocalSearchParams<{
    id: string;
    payoutId?: string;
    kind?: string;
  }>();
  return <PayoutForm investmentId={id} payoutId={payoutId} startKind={kind === "sale" ? "sale" : undefined} />;
}
