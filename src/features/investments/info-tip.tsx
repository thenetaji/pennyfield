import * as React from "react";
import { Modal, Pressable as RNPressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppIcon } from "@pennyfield/icons";
import { haptic, useTokens } from "@pennyfield/theme";
import { Button, Pressable, Text } from "@pennyfield/ui";

export const GLOSSARY = {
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
    title: "TDS",
    body: "Tax deducted at source on interest, usually 10%. Submit Form 15G or 15H to the issuer if you are eligible to avoid it.",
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
    title: "Credit to",
    body: "Account that receives each payment automatically. Choose Off to record payments manually.",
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
    body: "Interest: interest received. Principal: part of the principal returned. Maturity: principal repaid at maturity. Sale: proceeds from selling before maturity.",
  },
  saleInterest: {
    title: "Interest included",
    body: "Interest accrued up to the settlement date and included in the sale proceeds.",
  },
  paymentDate: {
    title: "Payment date",
    body: "The date the payment was credited or the sale was settled.",
  },
  paidInto: {
    title: "Account",
    body: "Account that receives the payment. Choose None to record it without changing an account balance.",
  },
  schedule: {
    title: "Payment schedule",
    body: "Dates and amounts of each interest payment and principal repayment. Edit to match your issuer's schedule.",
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
        accessibilityLabel={`What is ${entry.title}`}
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
        <RNPressable
          accessibilityLabel="Close"
          onPress={() => setOpen(false)}
          style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.35)" }}
        >
          <RNPressable onPress={() => undefined}>
            <View
              className="mx-3 rounded-[24px] bg-surface px-5 pb-4 pt-5"
              style={{ marginBottom: insets.bottom + 12 }}
            >
              <View className="flex-row items-center gap-2.5">
                <View
                  className="h-8 w-8 items-center justify-center rounded-[10px]"
                  style={{ backgroundColor: colors.accentSoft }}
                >
                  <AppIcon name="info.circle" size={18} color={colors.accent} />
                </View>
                <Text variant="title2">{entry.title}</Text>
              </View>
              <Text variant="body" tone="secondary" className="mt-3">
                {entry.body}
              </Text>
              <View className="mt-5">
                <Button size="lg" variant="secondary" onPress={() => setOpen(false)}>
                  Close
                </Button>
              </View>
            </View>
          </RNPressable>
        </RNPressable>
      </Modal>
    </>
  );
}
