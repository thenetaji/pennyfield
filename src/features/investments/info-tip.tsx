import * as React from "react";
import { Modal, Pressable as RNPressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppIcon } from "@pennyfield/icons";
import { haptic, useTokens } from "@pennyfield/theme";
import { Button, Pressable, Text } from "@pennyfield/ui";

export const GLOSSARY = {
  reportImport: {
    title: "Bond reports",
    body: "For Stable Money, add the investment report and any holdings or cashflow reports. For Wint Wealth, choose the Master Report.",
  },
  faceValue: {
    title: "Face value",
    body: "Amount the issuer repays per bond at maturity. Interest is calculated on this amount.",
  },
  cleanPrice: {
    title: "Clean price",
    body: "Bond price excluding interest accrued since the last payment.",
  },
  dirtyPrice: {
    title: "Dirty price",
    body: "Total price paid: clean price plus accrued interest.",
  },
  accrued: {
    title: "Accrued interest",
    body: "Interest earned since the last payment. It is paid to the seller on purchase and recovered at the next payment.",
  },
  premium: {
    title: "Premium or discount",
    body: "A price above face value is a premium and reduces your return. A price below face value is a discount and increases it.",
  },
  ytm: {
    title: "Yield to maturity",
    body: "Annual return if held to maturity, including purchase price, interest payments and principal repaid.",
  },
  coupon: {
    title: "Coupon rate",
    body: "Interest rate paid on face value. Your actual return differs if you paid a premium or discount.",
  },
  tds: {
    title: "Tax withheld",
    body: "Tax the issuer deducts from an interest payment before sending it to your account.",
  },
  xirr: {
    title: "Annualised return",
    body: "Annual return based on the actual dates and amounts invested and received.",
  },
  interestToCome: {
    title: "Interest remaining",
    body: "Interest still expected before maturity or sale, before tax.",
  },
  totalAtMaturity: {
    title: "Maturity value",
    body: "Principal plus interest expected by maturity, before tax.",
  },
  investmentType: {
    title: "Investment type",
    body: "Fixed deposit, bond, government bond, Treasury bill or other investment.",
  },
  issuer: {
    title: "Bank or issuer",
    body: "The bank, company or government body that holds the deposit or issues the bond and pays the interest.",
  },
  paidFrom: {
    title: "Paid from",
    body: "The account used to fund the investment. Choose Already invested if no transfer is needed.",
  },
  purchaseDate: {
    title: "Purchase date",
    body: "The date the investment was bought or funded.",
  },
  maturityDate: {
    title: "Maturity date",
    body: "The date the investment ends and the principal is due.",
  },
  payoutFrequency: {
    title: "Interest payment",
    body: "How often interest is paid: monthly, quarterly, semi-annually, annually, cumulative or at maturity.",
  },
  interestRate: {
    title: "Interest rate",
    body: "Annual rate paid on the principal, before tax.",
  },
  firstPayout: {
    title: "First payment",
    body: "The date of the first interest payment after purchase.",
  },
  interestPerPayout: {
    title: "Interest per payment",
    body: "Interest paid each time, before tax.",
  },
  maturityValue: {
    title: "Maturity value",
    body: "Amount returned at maturity. For a cumulative deposit, enter the total value including interest.",
  },
  autoCredit: {
    title: "Automatic credit",
    body: "Pennyfield records scheduled payments in the selected account when they are due. This does not move money at your bank.",
  },
  platform: {
    title: "Platform",
    body: "The app, broker or bank where the investment was bought, such as Stable Bonds, Wint Wealth or a bank.",
  },
  reference: {
    title: "Reference",
    body: "The deposit number or ISIN used to identify the investment, including on report imports.",
  },
  rating: {
    title: "Rating",
    body: "Credit rating from a rating agency. Higher ratings indicate lower credit risk.",
  },
  listed: {
    title: "Listed on an exchange",
    body: "Turn on if the bond trades on a stock exchange. This affects how capital gains are taxed.",
  },
  units: {
    title: "Units",
    body: "Number of bonds or units held.",
  },
  payoutTypes: {
    title: "Payment types",
    body: "Interest is income. Principal is a repayment of the amount invested. Maturity and sale payments close the holding.",
  },
  saleInterest: {
    title: "Interest included",
    body: "Interest included in the sale proceeds. Check the amount against your broker’s statement.",
  },
  paymentDate: {
    title: "Payment date",
    body: "Use the date the payment arrived or the sale settled. Recording a sale closes the holding.",
  },
  paidInto: {
    title: "Account",
    body: "Account that receives the payment. Choose None to record it without changing an account balance.",
  },
  schedule: {
    title: "Payment schedule",
    body: "Expected dates and amounts for interest and principal. Use the issuer’s schedule when you have it.",
  },
  payments: {
    title: "Payments",
    body: "Upcoming payments are scheduled. Due payments still need to be recorded. Received payments are already in your records.",
  },
  taxRules: {
    title: "Tax rules",
    body: "Choose the tax rules used for interest, withholding and capital gains.",
  },
  taxSlab: {
    title: "Tax slab",
    body: "Your income tax rate. It is used to estimate tax on interest and bond gains.",
  },
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;

/** A small "i" that opens a plain explanation of one term. */
export function InfoTip({ term, size = 15 }: { term: GlossaryKey; size?: number }) {
  const [open, setOpen] = React.useState(false);
  const { colors } = useTokens();
  const insets = useSafeAreaInsets();
  const entry = GLOSSARY[term];
  return (
    <>
      <Pressable
        role="button"
        accessibilityLabel={`About ${entry.title}`}
        hitSlop={10}
        scale={0.9}
        onPress={() => {
          haptic("selection");
          setOpen(true);
        }}
      >
        <AppIcon name="info.circle" size={size} color={colors.textTertiary} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View className="flex-1 justify-end" style={{ backgroundColor: "rgba(0,0,0,0.35)" }}>
          <RNPressable accessible={false} onPress={() => setOpen(false)} className="absolute inset-0" />
          <View
            accessibilityViewIsModal
            className="mx-3 gap-3 rounded-[24px] bg-surface px-5 pb-4 pt-5"
            style={{ marginBottom: insets.bottom + 12 }}
          >
            <Text variant="title2" accessibilityRole="header">{entry.title}</Text>
            <Text variant="body" tone="secondary">{entry.body}</Text>
            <Button className="mt-1" variant="secondary" onPress={() => setOpen(false)}>
              Done
            </Button>
          </View>
        </View>
      </Modal>
    </>
  );
}
