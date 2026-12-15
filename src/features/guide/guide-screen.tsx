import { useRouter } from "expo-router";
import * as React from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppIcon } from "@pennyfield/icons";
import { formatMoney, minorDigits } from "@pennyfield/money";
import { haptic, useTokens } from "@pennyfield/theme";
import { Button, Pressable, Text } from "@pennyfield/ui";

import { useActions } from "@/data/actions";
import { useSetting } from "@/data/hooks";

type Page = {
  icon: string;
  title: string;
  description: string;
  example: readonly [string, string][];
};

function guidePages(
  currency: string,
  includeAdvanced: boolean,
): readonly Page[] {
  const amount = (major: number) =>
    formatMoney(Math.round(major * 10 ** minorDigits(currency)), currency, {
      sign: "none",
    });
  const essentials: readonly Page[] = [
    {
      icon: "pencil",
      title: "Record a transaction",
      description:
        "Enter an amount, describe what you paid for, and choose a category. Add a note or receipt when you need more detail.",
      example: [
        ["Amount", amount(5)],
        ["Description", "Coffee"],
        ["Category", "Food & Drink"],
      ],
    },
    {
      icon: "square.grid.2x2",
      title: "Accounts and categories",
      description:
        "Accounts show where your money is. Categories group similar transactions so you can see where it goes.",
      example: [
        ["Account", "Cash"],
        ["Category", "Groceries"],
        ["Amount", amount(30)],
      ],
    },
    {
      icon: "arrow.left.arrow.right",
      title: "Move money with a transfer",
      description:
        "Choose Transfer when moving money between your accounts or paying your credit card bill. Transfers stay out of spending and income totals.",
      example: [
        ["From", "Bank account"],
        ["To", "Cash"],
        ["Amount", amount(50)],
      ],
    },
  ];
  if (!includeAdvanced) return essentials;
  return [
    ...essentials,
    {
      icon: "briefcase.fill",
      title: "Track business separately",
      description:
        "Turn on Business for a category in Categories. Its transactions get their own totals and stay out of personal spending.",
      example: [
        ["Category", "Business"],
        ["Shown in", "Business totals"],
      ],
    },
    {
      icon: "chart.line.uptrend.xyaxis",
      title: "Track your investments",
      description:
        "Add a deposit or bond in Investments with its amount, rate and maturity date. Record interest and repayments as they arrive.",
      example: [
        ["Amount invested", amount(1000)],
        ["Interest rate", "4%"],
      ],
    },
  ];
}

/** Shown after currency setup and available again from Settings. */
export function GuideScreen() {
  const router = useRouter();
  const actions = useActions();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors } = useTokens();
  const [currency] = useSetting("display_currency");
  const [guideSeen] = useSetting("guide_seen");
  const [firstRun] = React.useState(() => !guideSeen);
  const pages = React.useMemo(
    () => guidePages(currency, !firstRun),
    [currency, firstRun],
  );
  const scroller = React.useRef<ScrollView>(null);
  const [page, setPage] = React.useState(0);
  const last = page === pages.length - 1;

  const close = () => {
    actions.settings.set("guide_seen", true);
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const next = () => {
    haptic("selection");
    if (last) {
      if (!firstRun) return close();
      actions.settings.set("guide_seen", true);
      router.replace("/transaction/new");
      return;
    }
    const nextPage = page + 1;
    setPage(nextPage);
    scroller.current?.scrollTo({ x: nextPage * width, animated: true });
  };

  return (
    <View
      className="flex-1 bg-bg"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 12 }}
    >
      <View className="flex-row items-center justify-between px-6 py-3">
        <Text
          variant="footnote"
          tone="secondary"
          accessibilityLiveRegion="polite"
        >
          {`${page + 1} of ${pages.length}`}
        </Text>
        <Pressable role="button" onPress={close} hitSlop={12}>
          <Text variant="callout" tone="secondary">
            {firstRun ? "Skip" : "Close"}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) =>
          setPage(
            Math.max(
              0,
              Math.min(
                pages.length - 1,
                Math.round(event.nativeEvent.contentOffset.x / width),
              ),
            ),
          )
        }
      >
        {pages.map((item) => (
          <ScrollView
            key={item.title}
            style={{ width }}
            contentContainerClassName="grow justify-center px-6 py-6"
            showsVerticalScrollIndicator={false}
          >
            <View className="mb-6">
              <AppIcon name={item.icon} size={30} color={colors.text} />
            </View>
            <Text variant="title1" accessibilityRole="header">
              {item.title}
            </Text>
            <Text variant="body" tone="secondary" className="mt-3">
              {item.description}
            </Text>
            <View className="mt-6 overflow-hidden rounded-2xl bg-surface">
              {item.example.map(([label, value], index) => (
                <View
                  key={label}
                  className="flex-row items-center justify-between gap-4 px-4 py-4"
                  style={
                    index > 0
                      ? {
                          borderTopWidth: 0.5,
                          borderTopColor: colors.separator,
                        }
                      : undefined
                  }
                >
                  <Text variant="subhead" tone="secondary" className="shrink">
                    {label}
                  </Text>
                  <Text variant="body" className="shrink text-right">
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>
        ))}
      </ScrollView>
      <View
        className="flex-row justify-center gap-2 py-5"
        accessibilityElementsHidden
      >
        {pages.map((item, index) => (
          <View
            key={item.title}
            className="h-1.5 rounded-full"
            style={{
              width: index === page ? 20 : 6,
              backgroundColor: index === page ? colors.accent : colors.fill,
            }}
          />
        ))}
      </View>
      <View className="px-5">
        <Button size="lg" onPress={next}>
          {last ? (firstRun ? "Add your first transaction" : "Done") : "Next"}
        </Button>
      </View>
    </View>
  );
}
