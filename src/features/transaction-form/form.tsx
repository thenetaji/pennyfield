import { useRouter, type Href } from "expo-router";
import * as React from "react";
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  ScrollView,
  View,
  type TextInput,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useShallow } from "zustand/react/shallow";
import { keyToLocalMs, toDateKey } from "@pennyfield/dates";

import {
  AmountReadout,
  showToast,
  Button,
  Input,
  Pressable,
  SegmentedControl,
  Text,
} from "@pennyfield/ui";
import { Keypad, type KeypadKey } from "@pennyfield/ui";
import { AppIcon } from "@pennyfield/icons";
import { useActions } from "@/data/actions";
import {
  useAccounts,
  useBudgets,
  useCategories,
  usePeople,
  useRateLookup,
  usePeriodTransactions,
  useRecentCategories,
  useRecentMemos,
  useRecurringRule,
  useSettings,
  useFrequentTitles,
  useTagGroups,
  useTags,
  usePayeeAmounts,
  useTitleMemory,
  useTitleSuggestions,
  useTodayKey,
  useTransaction,
} from "@/data/hooks";
import { defaultTags } from "@/features/tags/model";
import { useDb } from "@/db/context";
import { knownName } from "@/db/repos/sameName";
import { ValidationError } from "@/db/errors";
import { normalizeTitle } from "@/db/repos/titleMemory";
import type { TitleMemoryRow } from "@/db/schema";
import { CategoryRowView } from "@/features/transaction-form/category-row";
import { guessCategories } from "@/lib/quick-line/guess";
import { FormChip, Hairline } from "@/features/transaction-form/chips";
import { ShakeView } from "@/features/transaction-form/shake-view";
import { useKeyboardState } from "@/features/entry/use-keyboard-inset";
import { AddFavourites } from "@/features/transaction-form/favourites";
import type { AddFavourite } from "@/db/repos/settings";
import {
  pickReceipt,
  RECEIPT_OPTIONS,
  type ReceiptSource,
} from "@/features/receipts/pick";
import { ReceiptThumb } from "@/features/receipts/receipt-thumb";
import { isLendingKind, type TransactionKind } from "@/lib/ledger";
import { applyDevPreset } from "@/features/transaction-form/dev-preset";
import {
  addSplitLine,
  autoReceives,
  budgetHint,
  buildRuleInput,
  buildTransactionInput,
  collapsedCategory,
  dateChipLabel,
  minuteOfDay,
  draftFromTransaction,
  emptyDraft,
  isSaveDisabled,
  KIND_SEGMENTS,
  kindChangePatch,
  rememberAccounts,
  lendTitle,
  lendToggle,
  newReceiptKey,
  receiptChanges,
  segmentOf,
  moneyShort,
  pickOtherAccount,
  removeSplitLine,
  repeatLabel,
  resolveDefaults,
  saveBlock,
  startSplit,
  updateSplitLine,
  type Draft,
  type SaveContext,
} from "@/features/transaction-form/logic";
import {
  MenuChip,
  type MenuOption,
} from "@/features/transaction-form/menu-chip";
import { SplitList } from "@/features/transaction-form/split-list";
import { selectDraft, useDraftStore } from "@/features/transaction-form/store";
import { offerSameName } from "@/features/transactions/same-name";
import { sumItems } from "@/features/transactions/day-groups";
import { useMoneyContext } from "@/features/transactions/use-money-context";
import {
  createKeypadState,
  deriveKeypad,
  keypadReducer,
  type KeypadState,
} from "@pennyfield/money";
import {
  currencySymbol,
  formatMoney,
  formatMoneyForSpeech,
  minorDigits,
} from "@pennyfield/money";
import { haptic, kindColors, useTokens } from "@pennyfield/theme";

export type FormParams = {
  kind?: string;
  accountId?: string;
  /** Transfer destination, e.g. a pocket being refilled. */
  toAccountId?: string;
  categoryId?: string;
  duplicateOf?: string;
  /** Quick-add prefill: title, amount in minor units and the currency that amount is in. */
  title?: string;
  amount?: string;
  currency?: string;
  ruleId?: string;
  /** Day the transaction happened, when it wasn't today. */
  date?: string;
  /** Quick-add prefill for lending and split bills. */
  personId?: string;
  memo?: string;
  /** The name a bank alert used, so a name typed over it is used next time. */
  bankName?: string;
  dev?: string;
};

type TransactionFormProps = {
  mode: "new" | "edit";
  transactionId?: string;
  params?: FormParams;
};

const KIND_LABELS = ["Expense", "Income", "Transfer", "Lend"] as const;
const ACCESSORY_ID = "transaction-form-done";
const devEnabled = __DEV__ || Platform.OS === "web";

const REPEAT_OPTIONS: readonly MenuOption[] = [
  { value: "never", label: "Never" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
  { value: "custom", label: "Custom…" },
];

const get = () => useDraftStore.getState();

function TransactionForm({
  mode,
  transactionId,
  params = {},
}: TransactionFormProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { inset: keyboardInset, visible: keyboardVisible } = useKeyboardState();
  const { colors } = useTokens();
  const actions = useActions();
  const db = useDb();
  const settings = useSettings();
  const accountsAll = useAccounts({ includeArchived: true });
  const categoriesAll = useCategories();
  const rates = useRateLookup();
  const todayKey = useTodayKey();
  const source = useTransaction(
    mode === "edit" ? transactionId : params.duplicateOf,
  );
  const rule = useRecurringRule(params.ruleId);
  const linkedRule = useRecurringRule(
    mode === "edit" ? source?.recurringRuleId : undefined,
  );
  const people = usePeople();
  const allTags = useTags();
  const tagGroups = useTagGroups();

  const [booted] = React.useState(() => {
    if (mode === "edit" && !source) return false;
    const activeAccounts = accountsAll.filter((a) => !a.archivedAt);
    const defaults = resolveDefaults({
      params,
      lastKind: settings.last_kind,
      lastAccountId: settings.last_account_id,
      defaultAccountId: settings.default_account_id,
      lastAccounts: settings.last_accounts,
      accounts: activeAccounts,
      categories: categoriesAll,
    });
    const now = Date.now();
    let draft: Draft = emptyDraft(defaults, now);
    // A new entry starts with each tag group's default tag.
    if (draft.kind === "expense" || draft.kind === "income")
      draft.tagIds = defaultTags(tagGroups, allTags);
    if (source) {
      draft = draftFromTransaction(
        source,
        mode === "edit" ? source.occurredAt : now,
      );
      draft.appliedTitleNorm = normalizeTitle(draft.title);
      // A duplicate is a new transaction: it keeps the person and tags but not the photos.
      if (mode !== "edit") draft.receipts = [];
    } else if (rule) {
      draft = draftFromTransaction(
        { ...rule, transferCurrency: null, occurredAt: now, splits: [] },
        now,
      );
      if (rule.kind === "transfer") draft.receives = rule.transferAmount;
      draft.appliedTitleNorm = normalizeTitle(draft.title);
    }
    if (
      !source &&
      !rule &&
      (params.title || (params.amount && !params.toAccountId))
    ) {
      draft.title = params.title ?? "";
      draft.appliedTitleNorm = normalizeTitle(draft.title);
      const minor = Number(params.amount);
      const account = activeAccounts.find((a) => a.id === draft.accountId);
      const sameCurrency =
        !params.currency || account?.currency === params.currency;
      if (
        draft.kind !== "transfer" &&
        Number.isInteger(minor) &&
        minor > 0 &&
        sameCurrency
      )
        draft.amount = minor;
    }
    // A pocket refill arrives with its amount but no title.
    if (!source && !rule && !params.title && params.toAccountId) {
      const minor = Number(params.amount);
      const account = activeAccounts.find((a) => a.id === draft.accountId);
      if (
        Number.isInteger(minor) &&
        minor > 0 &&
        (!params.currency || account?.currency === params.currency)
      )
        draft.amount = minor;
    }
    // A name used before, e.g. from a bank alert, brings its category and tags.
    if (!source && !rule && !draft.categoryId && draft.title && (draft.kind === "expense" || draft.kind === "income")) {
      const known = knownName(db, draft.title, draft.kind);
      if (known && categoriesAll.some((c) => c.id === known.categoryId && c.kind === draft.kind))
        draft.categoryId = known.categoryId;
      if (known) draft.tagIds = [...new Set([...draft.tagIds, ...known.tagIds])];
    }
    if (!source && !rule && params.date)
      draft.occurredAt = keyToLocalMs(params.date);
    if (!source && !rule && params.personId) draft.personId = params.personId;
    if (!source && !rule && params.memo) draft.memo = params.memo;
    if (devEnabled)
      draft = applyDevPreset(draft, params.dev, accountsAll, categoriesAll, {
        personId:
          (people.find((p) => p.name === "Rahul") ?? people[0])?.id ?? null,
        tagIds: allTags.slice(0, 2).map((t) => t.id),
      });
    useDraftStore.getState().init(draft);
    return true;
  });

  const draft = useDraftStore(useShallow(selectDraft));
  const focus = useDraftStore((s) => s.focus);

  const accountOf = (id: string | null) => accountsAll.find((a) => a.id === id);
  const activeAccounts = accountsAll.filter(
    (a) =>
      !a.archivedAt ||
      a.id === draft.accountId ||
      a.id === draft.transferAccountId,
  );
  const fromCurrency =
    accountOf(draft.accountId)?.currency ?? settings.display_currency;
  const toCurrency =
    accountOf(draft.transferAccountId)?.currency ?? fromCurrency;
  const fromDigits = minorDigits(fromCurrency);
  const toDigits = minorDigits(toCurrency);
  const isTransfer = draft.kind === "transfer";
  const fundingMain = accountOf(settings.funding_main_account_id);
  const toppedUp =
    !!fundingMain &&
    !!draft.accountId &&
    draft.accountId !== fundingMain.id &&
    settings.funded_accounts.includes(draft.accountId) &&
    ["expense", "lent", "repaid_by_me", "transfer"].includes(draft.kind) &&
    !(isTransfer && draft.transferAccountId === fundingMain.id);
  const isLend = isLendingKind(draft.kind);
  const kindColor = isTransfer
    ? kindColors.transfer
    : isLend
      ? kindColors.lend
      : draft.kind === "income"
        ? kindColors.income
        : kindColors.expense;
  const person = people.find((p) => p.id === draft.personId);
  // Ask reads the photo or sentence and shows cards to save; the empty form closes first.
  const fillWithAi = () => {
    router.back();
    setTimeout(
      () => router.push({ pathname: "/explore/ask", params: { attach: "1" } }),
      350,
    );
  };
  const crossCurrency = isTransfer && fromCurrency !== toCurrency;
  const budgets = useBudgets(
    draft.occurredAt ? toDateKey(draft.occurredAt) : todayKey,
  );
  const money = useMoneyContext();
  const todayItems = usePeriodTransactions({
    from: todayKey,
    to: todayKey,
    kinds: ["expense"],
  });
  const spentToday = React.useMemo(
    () => sumItems(todayItems, money).spent,
    [todayItems, money],
  );
  const hint =
    mode === "new" &&
    draft.kind === "expense" &&
    !draft.splits &&
    draft.amount > 0
      ? budgetHint(budgets, {
          categoryId: draft.categoryId,
          currency: fromCurrency,
          amount: draft.amount,
        })
      : null;

  const contextFor = (d: Draft): SaveContext => {
    const from = accountOf(d.accountId)?.currency ?? fromCurrency;
    const to = accountOf(d.transferAccountId)?.currency ?? from;
    return {
      sameCurrency: d.kind !== "transfer" || from === to,
      receivesAmount:
        d.receives ?? autoReceives(d.amount, from, to, rates(from, to)),
    };
  };
  const ctx = contextFor(draft);
  const block = saveBlock(draft, ctx);

  // -- keypad entry ---------------------------------------------------------------------------
  const digitsOf = (target: string) =>
    target === "receives" ? toDigits : fromDigits;
  const valueOf = (target: string): number => {
    const s = get();
    if (target === "amount") return s.amount;
    if (target === "receives") return contextFor(s).receivesAmount;
    return s.splits?.find((line) => `line:${line.key}` === target)?.amount ?? 0;
  };
  const [entry, setEntry] = React.useState<KeypadState>(() =>
    createKeypadState(fromDigits, get().amount),
  );
  const view = deriveKeypad(entry);
  const [keypadOpen, setKeypadOpen] = React.useState(mode === "new");
  const [inputFocus, setInputFocus] = React.useState<"title" | "memo" | null>(
    null,
  );
  const [detailsOpen, setDetailsOpen] = React.useState(() => {
    const current = get();
    return !!(
      current.receipts.length ||
      current.repeat ||
      linkedRule
    );
  });
  const scroller = React.useRef<ScrollView>(null);
  const scrollViewport = React.useRef<View>(null);
  const titleInput = React.useRef<TextInput>(null);
  const memoInput = React.useRef<TextInput>(null);
  const scrollY = React.useRef(0);
  const wasKeyboardVisible = React.useRef(keyboardVisible);
  const [viewportHeight, setViewportHeight] = React.useState(0);
  const [entryHeight, setEntryHeight] = React.useState(0);
  const [fieldsHeight, setFieldsHeight] = React.useState(0);
  const [favouritesHeight, setFavouritesHeight] = React.useState(0);
  const textEditing = inputFocus !== null || keyboardVisible;

  const revealInput = React.useCallback(() => {
    const input =
      inputFocus === "memo"
        ? memoInput.current
        : inputFocus === "title"
          ? titleInput.current
          : null;
    if (!input || !scroller.current) return;
    input.measureInWindow((_x, y, _width, height) => {
      scrollViewport.current?.measureInWindow(
        (_sx, top, _sw, visibleHeight) => {
          const bottom = top + visibleHeight - 16;
          if (y + height > bottom)
            scroller.current?.scrollTo({
              y: Math.max(0, scrollY.current + y + height - bottom),
              animated: true,
            });
          else if (y < top + 8)
            scroller.current?.scrollTo({
              y: Math.max(0, scrollY.current + y - top - 8),
              animated: true,
            });
        },
      );
    });
  }, [inputFocus]);

  React.useEffect(() => {
    const frame = requestAnimationFrame(revealInput);
    return () => cancelAnimationFrame(frame);
  }, [revealInput, keyboardInset, keyboardVisible, viewportHeight]);

  React.useEffect(() => {
    if (wasKeyboardVisible.current && !keyboardVisible) {
      titleInput.current?.blur();
      memoInput.current?.blur();
      setInputFocus(null);
      setKeypadOpen(true);
    }
    wasKeyboardVisible.current = keyboardVisible;
  }, [keyboardVisible]);
  const [initialMinute] = React.useState(() => minuteOfDay(get().occurredAt));
  const [catShake, setCatShake] = React.useState(0);
  const [splitShake, setSplitShake] = React.useState(0);
  const [personShake, setPersonShake] = React.useState(0);

  const focusTarget = (target: string, digits = digitsOf(target)) => {
    Keyboard.dismiss();
    get().setFocus(target);
    setEntry(createKeypadState(digits, valueOf(target)));
    setKeypadOpen(true);
  };

  const commit = (target: string, total: number) => {
    const s = get();
    if (target === "amount") s.patch({ amount: total });
    else if (target === "receives") s.patch({ receives: total });
    else if (s.splits)
      s.patch({
        splits: updateSplitLine(s.splits, target.slice(5), { amount: total }),
      });
  };

  const submit = () => {
    const d = get();
    const c = contextFor(d);
    const why = saveBlock(d, c);
    if (why === "category") {
      Keyboard.dismiss();
      scroller.current?.scrollTo({ y: 0, animated: true });
      setCatShake((n) => n + 1);
      haptic("error");
      return;
    }
    if (why === "person") {
      Keyboard.dismiss();
      scroller.current?.scrollTo({ y: 0, animated: true });
      setPersonShake((n) => n + 1);
      haptic("error");
      return;
    }
    if (why === "split_category") {
      Keyboard.dismiss();
      scroller.current?.scrollTo({ y: 0, animated: true });
      setDetailsOpen(true);
      setSplitShake((n) => n + 1);
      haptic("error");
      return;
    }
    if (why) {
      haptic("error");
      return;
    }
    let createdRuleId: string | null = null;
    try {
      let ruleId =
        mode === "edit"
          ? (source?.recurringRuleId ?? null)
          : (params.ruleId ?? null);
      if (d.repeat && !linkedRule) {
        const fallback =
          categoriesAll.find(
            (cat) => cat.id === (d.splits?.[0]?.categoryId ?? d.categoryId),
          )?.name ?? "";
        const input = buildRuleInput(d, c, fallback);
        if (input) {
          createdRuleId = actions.recurring.create(input).id;
          ruleId = createdRuleId;
        }
      }
      const input = buildTransactionInput(
        {
          ...d,
          title: lendTitle(d, people.find((p) => p.id === d.personId)?.name),
        },
        c,
        ruleId,
      );
      if (mode === "edit" && transactionId) {
        actions.transactions.update(transactionId, input);
        const { add, remove } = receiptChanges(
          d.receipts,
          source?.attachments.map((a) => a.id) ?? [],
        );
        saveReceipts(transactionId, add, remove);
        if (source) offerSameName(db, actions, source, 600);
      } else {
        const created = actions.transactions.create(input);
        saveReceipts(created.id, d.receipts, []);
        if (params.bankName && d.title.trim() && normalizeTitle(d.title) !== normalizeTitle(params.bankName))
          actions.sameName.remember(params.bankName, d.title);
        const intoPocket =
          d.kind === "transfer" &&
          settings.pockets.some((p) => p.accountId === d.transferAccountId);
        if (intoPocket && d.transferAccountId) {
          // After a refill, the next entry is most likely a spend from the pocket.
          actions.settings.set("last_kind", "expense");
          actions.settings.set("last_account_id", d.transferAccountId);
          actions.settings.set(
            "last_accounts",
            rememberAccounts(
              rememberAccounts(
                settings.last_accounts,
                d.kind,
                d.accountId,
                d.transferAccountId,
              ),
              "expense",
              d.transferAccountId,
              null,
            ),
          );
        } else {
          actions.settings.set(
            "last_accounts",
            rememberAccounts(
              settings.last_accounts,
              d.kind,
              d.accountId,
              d.transferAccountId,
            ),
          );
          if (
            d.kind === "expense" ||
            d.kind === "income" ||
            d.kind === "transfer"
          )
            actions.settings.set("last_kind", d.kind);
          if (d.accountId) actions.settings.set("last_account_id", d.accountId);
        }
        if (params.ruleId) actions.recurring.skip(params.ruleId);
      }
    } catch (error) {
      if (createdRuleId) actions.recurring.delete(createdRuleId);
      haptic("error");
      if (error instanceof ValidationError) return;
      throw error;
    }
    haptic("success");
    close();
    if (mode !== "edit")
      showToast({
        message: "Saved",
        actionLabel: "Add another",
        onAction: () => router.push("/transaction/new"),
      });
  };

  /** Photos are copied after the transaction is saved; a failure only costs the photo. */
  const saveReceipts = (
    id: string,
    add: readonly {
      uri: string;
      width: number | null;
      height: number | null;
    }[],
    remove: readonly string[],
  ) => {
    for (const attachmentId of remove)
      void actions.attachments.remove(attachmentId);
    if (add.length === 0) return;
    void Promise.all(
      add.map((r) =>
        actions.attachments.add(id, {
          uri: r.uri,
          width: r.width,
          height: r.height,
        }),
      ),
    ).catch(() =>
      showToast({ message: "Receipt not saved", haptic: "warning" }),
    );
  };

  const addReceipt = async (source: string) => {
    const image = await pickReceipt(source as ReceiptSource);
    if (image)
      get().patch({
        receipts: [...get().receipts, { key: newReceiptKey(), ...image }],
      });
  };

  const removeReceipt = (key: string) =>
    get().patch({ receipts: get().receipts.filter((r) => r.key !== key) });

  const openReceipt = (
    uri: string,
    width: number | null,
    height: number | null,
  ) =>
    router.push({
      pathname: "/transaction/receipt",
      params: { uri, w: String(width ?? 0), h: String(height ?? 0) },
    });

  const close = () => {
    if (router.canDismiss()) router.dismiss();
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const onKey = (key: KeypadKey) => {
    if (key === "=" && view.equalsIsSave) {
      submit();
      return;
    }
    const next = keypadReducer(entry, key === "backspace" ? "back" : key);
    setEntry(next);
    commit(focus, deriveKeypad(next).total);
  };

  const onDelete = () => {
    if (!transactionId) return;
    const snapshot = actions.transactions.delete(transactionId);
    if (router.canDismiss()) router.dismissAll();
    else close();
    if (snapshot)
      showToast({
        message: "Deleted",
        actionLabel: "Undo",
        onAction: () => actions.transactions.restore(snapshot),
      });
  };

  // -- draft changes --------------------------------------------------------------------------
  const changeKind = (index: number) => {
    const segment = KIND_SEGMENTS[index];
    if (!segment) return;
    const s = get();
    const kind: TransactionKind =
      segment === "lend" ? (isLendingKind(s.kind) ? s.kind : "lent") : segment;
    if (kind === s.kind) return;
    s.patch(
      kindChangePatch(
        s,
        kind,
        activeAccounts,
        categoriesAll,
        settings.last_accounts,
      ),
    );
    s.setFocus("amount");
    setEntry(createKeypadState(fromDigits, s.amount));
  };

  const changeAccount = (id: string) => {
    const s = get();
    const next = accountOf(id);
    if (!next) return;
    const patch: Partial<Draft> = { accountId: id, receives: null };
    if (s.kind === "transfer")
      patch.transferAccountId = pickOtherAccount(
        activeAccounts,
        id,
        s.transferAccountId,
      );
    const digitsChanged = minorDigits(next.currency) !== fromDigits;
    if (digitsChanged) {
      patch.amount = 0;
      if (s.splits)
        patch.splits = s.splits.map((line) => ({ ...line, amount: 0 }));
    }
    s.patch(patch);
    s.setFocus("amount");
    setEntry(
      createKeypadState(
        minorDigits(next.currency),
        digitsChanged ? 0 : s.amount,
      ),
    );
  };

  const changeToAccount = (id: string) => {
    get().patch({ transferAccountId: id, receives: null });
    if (focus === "receives") focusTarget("amount", fromDigits);
  };

  const startSplitting = () => {
    Keyboard.dismiss();
    setDetailsOpen(true);
    const s = get();
    s.patch({ splits: startSplit(s.amount, s.categoryId), categoryId: null });
  };

  const removeSplit = () => {
    const s = get();
    if (!s.splits) return;
    s.patch({ splits: null, categoryId: collapsedCategory(s.splits) });
    if (focus.startsWith("line:")) focusTarget("amount", fromDigits);
  };

  const removeLine = (key: string) => {
    const s = get();
    if (!s.splits) return;
    const next = removeSplitLine(s.splits, key);
    if (next === null) {
      s.patch({
        splits: null,
        categoryId: collapsedCategory(
          s.splits.filter((line) => line.key !== key),
        ),
      });
    } else {
      s.patch({ splits: next });
    }
    if (focus === `line:${key}`) focusTarget("amount", fromDigits);
  };

  const pickCategoryFor = (lineKey: string | null) => {
    get().setPickingLine(lineKey);
    router.push("/transaction/category");
  };

  // Category and tags filled from the name; they go away again if the name stops matching.
  const filled = React.useRef<{ categoryId: string | null; tagIds: string[] }>({ categoryId: null, tagIds: [] });
  const fillFromName = (title: string) => {
    const s = get();
    if (mode !== "new" || s.splits || (s.kind !== "expense" && s.kind !== "income")) return;
    const was = filled.current;
    const known = knownName(db, title, s.kind);
    const patch: Partial<Draft> = {};
    let categoryId: string | null = null;
    if (!s.categoryId || s.categoryId === was.categoryId) {
      categoryId = categoriesAll.some((c) => c.id === known?.categoryId && c.kind === s.kind)
        ? (known?.categoryId ?? null)
        : null;
      if (categoryId !== s.categoryId) patch.categoryId = categoryId;
    }
    const own = s.tagIds.filter((id) => !was.tagIds.includes(id));
    const tagIds = (known?.tagIds ?? []).filter((id) => !own.includes(id));
    if (tagIds.length > 0 || own.length !== s.tagIds.length) patch.tagIds = [...own, ...tagIds];
    filled.current = { categoryId, tagIds };
    if (Object.keys(patch).length > 0) s.patch(patch);
  };
  const changeTitle = (title: string) => {
    get().patch({ title });
    fillFromName(title);
  };

  const applySuggestion = (row: TitleMemoryRow) => {
    const s = get();
    const patch: Partial<Draft> = {
      title: row.title,
      appliedTitleNorm: row.titleNorm,
    };
    const fits =
      row.categoryId &&
      categoriesAll.some((c) => c.id === row.categoryId && c.kind === s.kind);
    if (!s.splits && fits) patch.categoryId = row.categoryId;
    s.patch(patch);
    fillFromName(row.title);
    const switchTo =
      row.accountId &&
      row.accountId !== s.accountId &&
      accountsAll.some((a) => a.id === row.accountId && !a.archivedAt)
        ? row.accountId
        : null;
    if (switchTo) changeAccount(switchTo);
    // Same merchant, usually the same price: fill the last amount when none is typed yet.
    const currency = accountOf(switchTo ?? get().accountId)?.currency;
    if (
      get().amount === 0 &&
      !get().splits &&
      row.lastAmount &&
      row.lastCurrency === currency
    ) {
      get().patch({ amount: row.lastAmount });
      if (get().focus === "amount")
        setEntry(
          createKeypadState(minorDigits(row.lastCurrency), row.lastAmount),
        );
    }
  };

  // -- derived view data ----------------------------------------------------------------------
  const recentKind = draft.kind === "income" ? "income" : "expense";
  const recents = useRecentCategories(recentKind);
  const kindCategories = categoriesAll.filter((c) => c.kind === recentKind);
  const titleNorm = normalizeTitle(draft.title);
  const typedSuggestions = useTitleSuggestions(draft.title, recentKind);
  const frequent = useFrequentTitles(6);
  // Before anything is typed, the names used most are one tap away.
  const suggestions = (
    titleNorm
      ? typedSuggestions
      : inputFocus === "title" && recentKind === "expense"
        ? frequent
        : []
  ).filter((row) => row.titleNorm !== titleNorm);
  const memoSuggestions = useRecentMemos(
    inputFocus === "memo" ? draft.title : "",
    inputFocus === "memo" ? draft.memo : "\u0000",
  );
  const showSuggestions =
    !isTransfer &&
    !isLend &&
    suggestions.length > 0 &&
    titleNorm !== draft.appliedTitleNorm;
  // Categories this title usually gets (or obviously is: "zomato" is food) lead the row while typing.
  const memory = useTitleMemory();
  const guessIds = React.useMemo(
    () =>
      isTransfer || isLend || draft.title.trim().length < 3
        ? []
        : guessCategories(draft.title, recentKind, {
            categories: kindCategories,
            memory,
          }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.title, recentKind, memory, isTransfer, isLend, categoriesAll],
  );
  const rowCategories = [
    ...guessIds
      .map((id) => kindCategories.find((c) => c.id === id))
      .filter((c): c is (typeof kindCategories)[number] => !!c),
    ...recents.filter((c) => !guessIds.includes(c.id)),
  ];
  const payeeAmounts = usePayeeAmounts(
    isTransfer || isLend ? "" : draft.title,
    recentKind,
    fromCurrency,
  );
  const showAmountChips =
    mode === "new" &&
    draft.amount === 0 &&
    !draft.splits &&
    payeeAmounts.length > 0;
  const pickAmount = (minor: number) => {
    haptic("selection");
    get().patch({ amount: minor });
    if (get().focus === "amount")
      setEntry(createKeypadState(fromDigits, minor));
  };
  const selectedCategory = kindCategories.find(
    (c) => c.id === draft.categoryId,
  );
  const showKeypad = keypadOpen && !textEditing;
  const timeChanged = minuteOfDay(draft.occurredAt) !== initialMinute;
  const readoutHeight = crossCurrency ? 152 : textEditing ? 80 : 112;
  const keyHeight = entryHeight && fieldsHeight
    ? Math.max(52, Math.min(64, Math.floor(
        (entryHeight - fieldsHeight - favouritesHeight - readoutHeight - insets.bottom - 48) / 4,
      )))
    : 52;
  const staticDisplay = (minor: number, digits: number) =>
    deriveKeypad(createKeypadState(digits, minor)).display;
  const mainFocused = focus === "amount";
  const receivesFocused = focus === "receives";
  const symbol = currencySymbol(fromCurrency);
  const fmt = (minor: number) =>
    moneyShort(minor, fromCurrency, formatMoney, fromDigits);
  const accountOptions: MenuOption[] = activeAccounts.map((a) => ({
    value: a.id,
    label: a.name,
  }));
  const toOptions = accountOptions.filter((o) => o.value !== draft.accountId);
  const repeatSelected = !draft.repeat
    ? "never"
    : draft.repeat.interval === 1
      ? draft.repeat.frequency
      : "custom";

  const onRepeat = (value: string) => {
    const s = get();
    if (value === "custom") {
      router.push("/transaction/repeat");
      return;
    }
    if (value === "never") s.patch({ repeat: null });
    else
      s.patch({
        repeat: {
          frequency: value as "daily",
          interval: 1,
          endDate: s.repeat?.endDate ?? null,
        },
      });
  };

  const showDone = () => {
    Keyboard.dismiss();
    setKeypadOpen(true);
  };
  const cardBorder = { borderWidth: 1, borderColor: colors.border };
  const detailSummary = [
    draft.receipts.length
      ? `${draft.receipts.length} ${draft.receipts.length === 1 ? "receipt" : "receipts"}`
      : null,
    linkedRule || draft.repeat ? "Repeats" : null,
    draft.splits ? "Split" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const applyFavourite = (favourite: AddFavourite) => {
    const account =
      activeAccounts.find(
        (a) =>
          a.id === favourite.accountId && a.currency === favourite.currency,
      ) ??
      activeAccounts.find(
        (a) => a.id === draft.accountId && a.currency === favourite.currency,
      ) ??
      activeAccounts.find((a) => a.currency === favourite.currency);
    if (!account) return;
    changeAccount(account.id);
    get().patch({
      kind: favourite.kind,
      transferAccountId: null,
      receives: null,
      personId: null,
      side: null,
      noFunding: false,
      splits: null,
      title: favourite.title,
      appliedTitleNorm: normalizeTitle(favourite.title),
      amount: favourite.amount,
      categoryId: categoriesAll.some(
        (c) => c.id === favourite.categoryId && c.kind === favourite.kind,
      )
        ? favourite.categoryId
        : null,
    });
    focusTarget("amount", minorDigits(favourite.currency));
  };

  if (!booted) return null;

  return (
    <View
      // Keep scroll views below this native boundary. Form sheets otherwise
      // resize flattened scroll views to the sheet frame, ignoring our layout.
      collapsable={false}
      className="flex-1 bg-bg"
      style={{ paddingTop: Platform.OS === "ios" ? 8 : 0 }}
    >
      <View className="min-h-12 flex-row items-center px-2">
        <Button
          variant="barSecondary"
          size="sm"
          onPress={close}
          accessibilityLabel="Cancel"
        >
          <Text variant="body">Cancel</Text>
        </Button>
        <Text
          variant="headline"
          accessibilityRole="header"
          numberOfLines={1}
          className="mx-2 min-w-0 flex-1 text-center"
        >
          {mode === "edit" ? "Edit transaction" : "Add transaction"}
        </Text>
        {mode === "edit" ? (
          <Pressable
            role="button"
            accessibilityLabel="Delete transaction"
            haptic="light"
            hitSlop={4}
            onPress={onDelete}
            className="h-9 w-9 items-center justify-center"
          >
            <AppIcon name="trash" size={19} color={colors.accent} />
          </Pressable>
        ) : null}
        {/* Opacity goes on the label: Button's text-variant press animation pins the button's own opacity to 1, overriding `opacity-40`. */}
        <Button
          variant="barPrimary"
          size="sm"
          disabled={isSaveDisabled(block)}
          onPress={submit}
          accessibilityLabel="Save"
        >
          <Text
            variant="headline"
            style={isSaveDisabled(block) ? { opacity: 0.4 } : undefined}
          >
            Save
          </Text>
        </Button>
      </View>
      <View className="px-4 pb-1 pt-1">
        <SegmentedControl
          values={KIND_LABELS}
          selectedIndex={KIND_SEGMENTS.indexOf(segmentOf(draft.kind))}
          onChange={changeKind}
          accessibilityLabel="Transaction type"
          tintColor={kindColor}
          className="w-full"
        />
      </View>

      <View
        collapsable={false}
        className="flex-1"
        style={{ paddingBottom: keyboardInset }}
        onLayout={(event) => setEntryHeight(event.nativeEvent.layout.height)}
      >
        <View ref={scrollViewport} collapsable={false} className="flex-1">
          <ScrollView
            ref={scroller}
            className="flex-1"
            contentContainerStyle={{ flexGrow: 1, paddingBottom: 8 }}
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustContentInsets={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets={false}
            showsVerticalScrollIndicator={false}
            onLayout={(event) =>
              setViewportHeight(event.nativeEvent.layout.height)
            }
            onContentSizeChange={revealInput}
            onScroll={(event) => {
              scrollY.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
          >
            <View
              className="justify-center py-2"
              style={{
                minHeight: readoutHeight,
                flexGrow: showKeypad ? 1 : 0,
              }}
            >
              <View style={{ opacity: receivesFocused ? 0.45 : 1 }}>
                <AmountReadout
                  symbol={symbol}
                  value={
                    mainFocused
                      ? view.display
                      : staticDisplay(draft.amount, fromDigits)
                  }
                  expression={mainFocused ? view.expression : ""}
                  color={kindColor}
                  onPress={() => focusTarget("amount")}
                  accessibilityLabel={`Amount, ${formatMoneyForSpeech(draft.amount, fromCurrency, { sign: "none" })}`}
                />
              </View>
              {showAmountChips ? (
                <View className="mt-2 flex-row justify-center gap-2 px-6">
                  {payeeAmounts.map((minor) => (
                    <FormChip
                      key={minor}
                      label={staticDisplay(minor, fromDigits)}
                      icon="clock.arrow.circlepath"
                      onPress={() => pickAmount(minor)}
                      accessibilityLabel={`Use ${formatMoneyForSpeech(minor, fromCurrency, { sign: "none" })}`}
                    />
                  ))}
                </View>
              ) : hint && !inputFocus ? (
                <Text
                  variant="footnote"
                  tone={hint.after < 0 ? "warning" : "secondary"}
                  numeric
                  numberOfLines={1}
                  className="mt-1 px-6 text-center"
                  accessibilityLiveRegion="polite"
                >
                  {hint.after < 0
                    ? `${formatMoney(-hint.after, fromCurrency, { sign: "none", decimals: 0 })} over ${hint.name} after this`
                    : `${formatMoney(hint.after, fromCurrency, { sign: "none", decimals: 0 })} left in ${hint.name} after this`}
                </Text>
              ) : mode === "new" &&
                draft.kind === "expense" &&
                spentToday > 0 &&
                !inputFocus ? (
                <Text
                  variant="footnote"
                  tone="secondary"
                  numeric
                  numberOfLines={1}
                  className="mt-1 px-6 text-center"
                >
                  {`${formatMoney(spentToday, money.displayCurrency, { locale: money.locale, sign: "none", decimals: 0 })} spent today`}
                </Text>
              ) : null}
              {crossCurrency ? (
                <View style={{ opacity: receivesFocused ? 1 : 0.7 }}>
                  <AmountReadout
                    symbol={currencySymbol(toCurrency)}
                    value={
                      receivesFocused
                        ? view.display
                        : staticDisplay(ctx.receivesAmount, toDigits)
                    }
                    expression={
                      receivesFocused && view.expression
                        ? `Receives  ${view.expression}`
                        : "Receives"
                    }
                    color={kindColor}
                    onPress={() => focusTarget("receives")}
                    accessibilityLabel={`Receives, ${formatMoneyForSpeech(ctx.receivesAmount, toCurrency, { sign: "none" })}`}
                  />
                </View>
              ) : null}
            </View>

            <View
              className="mx-4 overflow-hidden rounded-2xl bg-surface"
              style={cardBorder}
              onLayout={(event) => setFieldsHeight(event.nativeEvent.layout.height)}
            >
              <Input
                ref={titleInput}
                variant="inline"
                value={draft.title}
                onChangeText={changeTitle}
                placeholder="Merchant or description"
                accessibilityLabel="Title"
                autoCapitalize="sentences"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => memoInput.current?.focus()}
                onFocus={() => setInputFocus("title")}
                onBlur={() =>
                  setInputFocus((cur) => (cur === "title" ? null : cur))
                }
                inputAccessoryViewID={ACCESSORY_ID}
                className="min-h-12 px-4 py-3"
              />
              {showSuggestions ? (
                <View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerClassName="items-center gap-2 px-4 pb-3"
                  >
                    {suggestions.map((row) => (
                      <FormChip
                        key={row.titleNorm}
                        label={row.title}
                        hint={
                          row.lastAmount != null && row.lastCurrency
                            ? moneyShort(
                                row.lastAmount,
                                row.lastCurrency,
                                formatMoney,
                                minorDigits(row.lastCurrency),
                              )
                            : undefined
                        }
                        onPress={() => applySuggestion(row)}
                        accessibilityLabel={`Use ${row.title}`}
                      />
                    ))}
                  </ScrollView>
                </View>
              ) : null}
              <Hairline />
              <Input
                ref={memoInput}
                variant="inline"
                value={draft.memo}
                onChangeText={(memo) => get().patch({ memo })}
                placeholder="Note (optional)"
                accessibilityLabel="Note"
                multiline
                numberOfLines={1}
                autoCapitalize="sentences"
                returnKeyType="done"
                submitBehavior="blurAndSubmit"
                onSubmitEditing={showDone}
                onFocus={() => setInputFocus("memo")}
                onBlur={() =>
                  setInputFocus((cur) => (cur === "memo" ? null : cur))
                }
                onContentSizeChange={revealInput}
                inputAccessoryViewID={ACCESSORY_ID}
                className="max-h-[120px] min-h-12 px-4 py-3"
              />
              {inputFocus === "memo" && memoSuggestions.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerClassName="items-center gap-2 px-4 pb-3"
                >
                  {memoSuggestions.map((memo) => (
                    <FormChip
                      key={memo}
                      label={memo}
                      onPress={() => get().patch({ memo })}
                      accessibilityLabel={`Use note ${memo}`}
                    />
                  ))}
                </ScrollView>
              ) : null}
              <Hairline />

              <View>
                {isTransfer ? (
                  <View className="h-14 flex-row items-center gap-2 px-4">
                    <View className="min-w-0 shrink">
                      <MenuChip
                        label={accountOf(draft.accountId)?.name ?? "From"}
                        icon="creditcard"
                        title="From"
                        options={accountOptions}
                        selected={draft.accountId}
                        onSelect={changeAccount}
                        accessibilityLabel={`From account, ${accountOf(draft.accountId)?.name ?? "none"}`}
                        shrink
                      />
                    </View>
                    <AppIcon
                      name="arrow.right"
                      size={13}
                      color={colors.textTertiary}
                    />
                    <View className="min-w-0 shrink">
                      <MenuChip
                        label={accountOf(draft.transferAccountId)?.name ?? "To"}
                        icon="creditcard"
                        title="To"
                        options={toOptions}
                        selected={draft.transferAccountId}
                        onSelect={changeToAccount}
                        accessibilityLabel={`To account, ${accountOf(draft.transferAccountId)?.name ?? "none"}`}
                        shrink
                      />
                    </View>
                  </View>
                ) : isLend ? (
                  <ShakeView trigger={personShake}>
                    <View className="h-14 flex-row items-center gap-3 px-4">
                      <SegmentedControl
                        values={lendToggle(draft.kind as never).labels}
                        selectedIndex={lendToggle(
                          draft.kind as never,
                        ).kinds.indexOf(draft.kind as never)}
                        onChange={(i) => {
                          const next = lendToggle(draft.kind as never).kinds[i];
                          if (next) get().patch({ kind: next });
                        }}
                        accessibilityLabel="Lending direction"
                        className="w-[168px]"
                      />
                      <View className="min-w-0 flex-1 items-end">
                        <FormChip
                          label={person?.name ?? "Person"}
                          icon="person"
                          selected={!!person}
                          shrink
                          onPress={() => router.push("/transaction/person")}
                          accessibilityLabel={`Person, ${person?.name ?? "none"}`}
                        />
                      </View>
                    </View>
                  </ShakeView>
                ) : draft.splits ? (
                  <SplitList
                    lines={draft.splits}
                    total={draft.amount}
                    categories={kindCategories}
                    focusKey={focus.startsWith("line:") ? focus.slice(5) : null}
                    liveDisplay={view.display}
                    symbol={symbol}
                    formatAmount={fmt}
                    shakeTrigger={splitShake}
                    onFocusLine={(key) => focusTarget(`line:${key}`)}
                    onPickCategory={pickCategoryFor}
                    onRemoveLine={removeLine}
                    onAddLine={() => {
                      const s = get();
                      if (s.splits) s.patch({ splits: addSplitLine(s.splits) });
                    }}
                    onRemoveSplit={removeSplit}
                  />
                ) : (
                  <CategoryRowView
                    recents={rowCategories}
                    selected={selectedCategory}
                    shakeTrigger={catShake}
                    onSelect={(id) => get().patch({ categoryId: id })}
                    onAll={() => pickCategoryFor(null)}
                  />
                )}
              </View>
              {isLend ? null : (
                <>
                  <Hairline />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerClassName="items-center gap-2 px-4 py-2.5"
                    accessibilityLabel="Tags"
                  >
                    {allTags.map((tag) => {
                      const on = draft.tagIds.includes(tag.id);
                      return (
                        <FormChip
                          key={tag.id}
                          label={`#${tag.name}`}
                          selected={on}
                          onPress={() =>
                            get().patch({
                              tagIds: on
                                ? draft.tagIds.filter((id) => id !== tag.id)
                                : [...draft.tagIds, tag.id],
                            })
                          }
                          accessibilityLabel={`Tag ${tag.name}, ${on ? "on" : "off"}`}
                        />
                      );
                    })}
                    <FormChip
                      label={
                        allTags.length === 0 ? "Add tags" : "Edit tags"
                      }
                      icon={allTags.length === 0 ? "tag" : "plus"}
                      onPress={() => router.push("/transaction/tags")}
                      accessibilityLabel="Create or manage tags"
                    />
                  </ScrollView>
                </>
              )}
              <Hairline />

              <View className="flex-row flex-wrap items-center gap-3 px-4 py-3">
                {isTransfer ? null : (
                  <View className="max-w-full shrink">
                    <MenuChip
                      label={accountOf(draft.accountId)?.name ?? "Account"}
                      icon="creditcard"
                      title="Account"
                      options={accountOptions}
                      selected={draft.accountId}
                      onSelect={changeAccount}
                      accessibilityLabel={`Account, ${accountOf(draft.accountId)?.name ?? "none"}`}
                      shrink
                    />
                  </View>
                )}
                <FormChip
                  label={dateChipLabel(draft.occurredAt, todayKey, timeChanged)}
                  icon="calendar"
                  onPress={() => router.push("/transaction/date")}
                  accessibilityLabel={`Date, ${dateChipLabel(draft.occurredAt, todayKey, timeChanged)}`}
                />
                {toppedUp && fundingMain ? (
                  <FormChip
                    label={
                      draft.noFunding ? "No top-up" : `From ${fundingMain.name}`
                    }
                    icon="swap"
                    selected={!draft.noFunding}
                    onPress={() => get().patch({ noFunding: !draft.noFunding })}
                    accessibilityLabel={
                      draft.noFunding
                        ? `No top-up from ${fundingMain.name}, tap to top up`
                        : `Top up from ${fundingMain.name}, tap to skip`
                    }
                  />
                ) : null}
              </View>
              <Hairline />
              <Pressable
                role="button"
                accessibilityLabel={
                  detailsOpen ? "Hide details" : "More details"
                }
                accessibilityState={{ expanded: detailsOpen }}
                onPress={() => {
                  setDetailsOpen((open) => !open);
                }}
                className="min-h-12 flex-row items-center gap-3 px-4 py-3"
              >
                <View className="min-w-0 flex-1 gap-1">
                  <Text variant="callout">
                    {detailsOpen ? "Details" : "More details"}
                  </Text>
                  {!detailsOpen && detailSummary ? (
                    <Text variant="footnote" tone="secondary">
                      {detailSummary}
                    </Text>
                  ) : null}
                </View>
                <AppIcon
                  name={detailsOpen ? "chevron.up" : "chevron.down"}
                  size={12}
                  color={colors.textTertiary}
                />
              </Pressable>

              {detailsOpen ? (
                <>
                  <Hairline />
                  <View className="flex-row flex-wrap items-center gap-3 px-4 py-3">
                    <MenuChip
                      label="Receipt"
                      icon="camera"
                      title="Receipt"
                      options={RECEIPT_OPTIONS}
                      selected={null}
                      onSelect={(value) => void addReceipt(value)}
                      highlight={draft.receipts.length > 0}
                      accessibilityLabel={`Receipt, ${draft.receipts.length === 0 ? "none" : `${draft.receipts.length} attached`}`}
                    />
                    {isLend ? null : linkedRule ? (
                      <FormChip
                        label={repeatLabel(linkedRule)}
                        icon="repeat"
                        selected
                        onPress={() =>
                          router.push(`/recurring/${linkedRule.id}` as Href)
                        }
                        accessibilityLabel={`Repeats, ${repeatLabel(linkedRule)}`}
                      />
                    ) : (
                      <MenuChip
                        label={repeatLabel(draft.repeat)}
                        icon="repeat"
                        title="Repeat"
                        options={REPEAT_OPTIONS}
                        selected={repeatSelected}
                        onSelect={onRepeat}
                        highlight={draft.repeat !== null}
                        accessibilityLabel={`Repeat, ${repeatLabel(draft.repeat)}`}
                      />
                    )}
                    {isTransfer || isLend || draft.splits ? null : (
                      <FormChip
                        label="Split"
                        icon="square.split.2x1"
                        onPress={startSplitting}
                        accessibilityLabel="Split"
                      />
                    )}
                    {mode === "new" ? (
                      <FormChip
                        label="Fill with AI"
                        icon="sparkles"
                        onPress={fillWithAi}
                        accessibilityLabel="Fill with AI from a photo, screenshot or a sentence"
                      />
                    ) : null}
                  </View>
                  {draft.receipts.length > 0 ? (
                    <>
                      <Hairline />
                      <View className="flex-row flex-wrap gap-3 px-4 py-3">
                        {draft.receipts.map((receipt) => (
                          <ReceiptThumb
                            key={receipt.key}
                            uri={receipt.uri}
                            size={48}
                            onPress={() =>
                              openReceipt(
                                receipt.uri,
                                receipt.width,
                                receipt.height,
                              )
                            }
                            onRemove={() => removeReceipt(receipt.key)}
                          />
                        ))}
                      </View>
                    </>
                  ) : null}
                </>
              ) : null}
            </View>
          </ScrollView>
        </View>

        {showKeypad ? (
          <View collapsable={false} className="bg-bg" style={{ flexShrink: 0, paddingBottom: insets.bottom }}>
            <View collapsable={false} onLayout={(event) => setFavouritesHeight(event.nativeEvent.layout.height)}>
              {mode === "new" && !isTransfer && !isLend && !draft.splits ? (
                <AddFavourites
                  kind={draft.kind === "income" ? "income" : "expense"}
                  onSelect={applyFavourite}
                />
              ) : null}
            </View>
            <Keypad
              keyHeight={keyHeight}
              onKey={onKey}
              onLongBackspace={() => {
                const next = keypadReducer(entry, "clear");
                setEntry(next);
                commit(focus, 0);
              }}
              showDecimal={digitsOf(focus) > 0}
              saveMode={view.equalsIsSave}
              saveDisabled={isSaveDisabled(block)}
              saveColor={kindColor}
            />
          </View>
        ) : null}
      </View>

      {Platform.OS === "ios" ? (
        <InputAccessoryView nativeID={ACCESSORY_ID}>
          <View className="h-11 flex-row items-center justify-end border-t border-border bg-surface px-2">
            <Button
              variant="barSecondary"
              size="sm"
              onPress={showDone}
              accessibilityLabel="Done"
            >
              <Text variant="body">Done</Text>
            </Button>
            {isSaveDisabled(block) ? null : (
              <Button
                variant="barPrimary"
                size="sm"
                onPress={submit}
                accessibilityLabel="Save transaction"
              >
                <Text variant="headline">Save</Text>
              </Button>
            )}
          </View>
        </InputAccessoryView>
      ) : null}
    </View>
  );
}

export { TransactionForm };
