import { addDays, keyToLocalMs, toDateKey, type DateKey } from "@pennyfield/dates";
import { formatMoney } from "@pennyfield/money";
import { occurrencesBetween, type Frequency } from "@/lib/recurring";

export type ReminderTrigger =
  | { type: "daily"; hour: number; minute: number }
  | { type: "monthly"; day: number; hour: number; minute: number }
  | { type: "date"; at: number };

export interface PlannedNotification {
  /** Stable identifier: scheduling the same id twice replaces, never duplicates. */
  id: string;
  kind: "daily" | "bill" | "budget" | "price" | "investment" | "balance_check";
  title: string;
  body: string;
  trigger: ReminderTrigger;
}

export interface ReminderSettings {
  dailyEnabled: boolean;
  /** 'HH:mm', local time. */
  dailyTime: string;
  bills: boolean;
  budgets: boolean;
  investments: boolean;
  balanceCheck?: boolean;
}

/** iOS keeps at most 64 pending local notifications; stay below it. */
export const MAX_SCHEDULED = 60;
export const BILL_WINDOW_DAYS = 30;
/** Local hour at which "due tomorrow" reminders fire. */
export const BILL_REMINDER_HOUR = 9;
export const BUDGET_THRESHOLDS = [80, 100] as const;

export function parseTime(time: string): { hour: number; minute: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  const hour = match ? Number(match[1]) : 21;
  const minute = match ? Number(match[2]) : 0;
  return hour > 23 || minute > 59 ? { hour: 21, minute: 0 } : { hour, minute };
}

export function planDailyReminder(
  settings: Pick<ReminderSettings, "dailyEnabled" | "dailyTime">,
): PlannedNotification | null {
  if (!settings.dailyEnabled) return null;
  const { hour, minute } = parseTime(settings.dailyTime);
  return {
    id: "daily",
    kind: "daily",
    title: "Log today",
    body: "Add what you spent today.",
    trigger: { type: "daily", hour, minute },
  };
}

/** Recurs even if the app is not opened between monthly checks. */
export function planBalanceCheck(): PlannedNotification {
  return {
    id: "balance_check",
    kind: "balance_check",
    title: "Check your balances",
    body: "Compare your account balances with your bank.",
    trigger: { type: "monthly", day: 1, hour: BILL_REMINDER_HOUR, minute: 0 },
  };
}

export interface BillRule {
  id: string;
  kind: string;
  title: string;
  amount: number;
  currency: string;
  frequency: Frequency;
  interval: number;
  anchorDay: number | null;
  startDate: DateKey;
  endDate: DateKey | null;
  nextDue: DateKey;
  pausedAt: number | null;
}

/**
 * One reminder per due date in the next `days` days for every active expense rule, fired at
 * 09:00 local the day before. Reminders already in the past are dropped.
 */
export function planBillReminders(
  rules: readonly BillRule[],
  now: number,
  options: { days?: number; locale?: string } = {},
): PlannedNotification[] {
  const today = toDateKey(now);
  const horizon = addDays(today, options.days ?? BILL_WINDOW_DAYS);
  const out: PlannedNotification[] = [];
  for (const rule of rules) {
    if (rule.kind !== "expense" || rule.pausedAt !== null) continue;
    for (const due of occurrencesBetween(rule, rule.nextDue, horizon, {
      endDate: rule.endDate,
      limit: 40,
    })) {
      const at = keyToLocalMs(addDays(due, -1), BILL_REMINDER_HOUR);
      if (at <= now) continue;
      out.push({
        id: `bill:${rule.id}:${due}`,
        kind: "bill",
        title: rule.title || "Bill due",
        body: `Due tomorrow, ${formatMoney(rule.amount, rule.currency, { sign: "none", locale: options.locale })}.`,
        trigger: { type: "date", at },
      });
    }
  }
  return out.sort(
    (a, b) =>
      triggerTime(a, now) - triggerTime(b, now) || a.id.localeCompare(b.id),
  );
}

export interface BudgetProgressInput {
  budgetId: string;
  name: string;
  /** Budget limit and spend in the budget's currency. */
  amount: number;
  spent: number;
  currency: string;
  /** First day of the budget's current period; part of the alert key so each period alerts afresh. */
  periodFrom: DateKey;
}

export const budgetAlertKey = (
  budgetId: string,
  periodFrom: DateKey,
  threshold: number,
) => `${budgetId}:${periodFrom}:${threshold}`;

export interface BudgetAlertPlan {
  notifications: PlannedNotification[];
  /** Alerts that now count as raised. Store it and pass it back as `fired` next time. */
  fired: string[];
}

/**
 * Alerts when a budget reaches 80% and 100% of its limit. `fired` holds alerts already raised so
 * a reschedule never repeats one; a threshold that is no longer reached (spend deleted, new period)
 * leaves `fired`, so crossing it again alerts again. Crossing both at once raises only the 100% alert.
 */
export function planBudgetAlerts(
  progress: readonly BudgetProgressInput[],
  fired: readonly string[],
  now: number,
  options: { locale?: string } = {},
): BudgetAlertPlan {
  const already = new Set(fired);
  const next: string[] = [];
  const notifications: PlannedNotification[] = [];
  for (const p of progress) {
    if (p.amount <= 0) continue;
    const reached = BUDGET_THRESHOLDS.filter(
      (t) => p.spent * 100 >= p.amount * t,
    );
    for (const t of reached)
      next.push(budgetAlertKey(p.budgetId, p.periodFrom, t));
    const top = reached[reached.length - 1];
    if (
      top === undefined ||
      already.has(budgetAlertKey(p.budgetId, p.periodFrom, top))
    )
      continue;
    const left = p.amount - p.spent;
    const money = (value: number) =>
      formatMoney(Math.abs(value), p.currency, {
        sign: "none",
        locale: options.locale,
      });
    notifications.push({
      id: `budget:${budgetAlertKey(p.budgetId, p.periodFrom, top)}`,
      kind: "budget",
      title: p.name,
      body:
        top >= 100
          ? left < 0
            ? `Over budget by ${money(left)}.`
            : "Budget reached."
          : `80% used, ${money(left)} left.`,
      // A moment from now so the system delivers it as a normal local notification.
      trigger: { type: "date", at: now + 2000 },
    });
  }
  return { notifications, fired: next };
}

function triggerTime(n: PlannedNotification, now: number): number {
  return n.trigger.type === "date" ? n.trigger.at : now;
}

export interface InvestmentReminderInput {
  id: string;
  name: string;
  amount: number;
  currency: string;
  payout: string;
  buyDate: DateKey;
  maturityDate: DateKey | null;
  closedOn: DateKey | null;
}

export const MATURITY_NOTICE_DAYS = 3;
/** Interest certificates for the year to March usually arrive by mid-April. */
const INTEREST_PROMPT_DAY = "04-15";

/**
 * A reminder before each open investment matures, and, under Indian rules, each April a prompt to
 * record last year's interest on cumulative deposits, which is taxed every year though nothing is paid out.
 */
export function planInvestmentReminders(
  investments: readonly InvestmentReminderInput[],
  now: number,
  options: { india: boolean; locale?: string; days?: number },
): PlannedNotification[] {
  const today = toDateKey(now);
  const horizon = addDays(today, options.days ?? BILL_WINDOW_DAYS * 2);
  const out: PlannedNotification[] = [];
  for (const inv of investments) {
    if (inv.closedOn || !inv.maturityDate || inv.maturityDate > horizon)
      continue;
    const at = keyToLocalMs(
      addDays(inv.maturityDate, -MATURITY_NOTICE_DAYS),
      BILL_REMINDER_HOUR,
    );
    if (at <= now) continue;
    out.push({
      id: `investment:${inv.id}:${inv.maturityDate}`,
      kind: "investment",
      title: `${inv.name} matures in ${MATURITY_NOTICE_DAYS} days`,
      body: `${formatMoney(inv.amount, inv.currency, { sign: "none", locale: options.locale })} invested. Add the payout when it arrives.`,
      trigger: { type: "date", at },
    });
  }
  if (options.india) {
    const year = Number(today.slice(0, 4));
    let prompt = `${year}-${INTEREST_PROMPT_DAY}`;
    if (keyToLocalMs(prompt, BILL_REMINDER_HOUR) <= now)
      prompt = `${year + 1}-${INTEREST_PROMPT_DAY}`;
    const yearStart = `${prompt.slice(0, 4)}-04-01`;
    const cumulative = investments.filter(
      (inv) =>
        inv.payout === "cumulative" &&
        !inv.closedOn &&
        inv.buyDate < yearStart &&
        (!inv.maturityDate || inv.maturityDate >= yearStart),
    );
    const first = cumulative[0];
    if (first)
      out.push({
        id: `investment:interest:${prompt}`,
        kind: "investment",
        title: "Add last year's interest",
        body:
          cumulative.length === 1
            ? `Copy it for ${first.name} from the interest certificate.`
            : `Copy it for ${first.name} and ${cumulative.length - 1} more from the interest certificates.`,
        trigger: { type: "date", at: keyToLocalMs(prompt, BILL_REMINDER_HOUR) },
      });
  }
  return out;
}

export interface PlanInput {
  settings: ReminderSettings;
  rules: readonly BillRule[];
  investments?: readonly InvestmentReminderInput[];
  indiaTax?: boolean;
  budgets: readonly BudgetProgressInput[];
  fired: readonly string[];
  now: number;
  locale?: string;
}

export interface PriceRiseInput {
  title: string;
  from: number;
  to: number;
  percent: number;
  dateKey: DateKey;
  currency: string;
}

const PRICE_ALERT_DELAY_MS = 5000;
const KEEP_FIRED_PRICES = 50;

/** One alert per price rise, once: `fired` remembers it even after it has gone from the list. */
export function planPriceAlerts(
  rises: readonly PriceRiseInput[],
  fired: readonly string[],
  now: number,
  options: { locale?: string } = {},
): { notifications: PlannedNotification[]; fired: string[] } {
  const already = new Set(fired);
  const fresh = rises.filter((r) => !already.has(`${r.title}:${r.dateKey}`));
  const amount = (minor: number, currency: string) =>
    formatMoney(minor, currency, { locale: options.locale, sign: "none" });
  return {
    notifications: fresh.map((r) => ({
      id: `price:${r.title}:${r.dateKey}`,
      kind: "price",
      title: `${r.title} went up ${r.percent}%`,
      body: `From ${amount(r.from, r.currency)} to ${amount(r.to, r.currency)}.`,
      trigger: { type: "date", at: now + PRICE_ALERT_DELAY_MS },
    })),
    fired: [...fired, ...fresh.map((r) => `${r.title}:${r.dateKey}`)].slice(-KEEP_FIRED_PRICES),
  };
}

export interface ReminderPlan {
  notifications: PlannedNotification[];
  /** Persist as `reminder_budget_fired`. */
  fired: string[];
}

/** Everything that should be scheduled right now, capped at {@link MAX_SCHEDULED}; budget alerts and the daily reminder win over bills. */
export function planReminders(input: PlanInput): ReminderPlan {
  const daily = planDailyReminder(input.settings);
  const budget = input.settings.budgets
    ? planBudgetAlerts(input.budgets, input.fired, input.now, {
        locale: input.locale,
      })
    : { notifications: [], fired: [...input.fired] };
  const bills = input.settings.bills
    ? planBillReminders(input.rules, input.now, { locale: input.locale })
    : [];
  const investments = input.settings.investments
    ? planInvestmentReminders(input.investments ?? [], input.now, {
        india: input.indiaTax ?? false,
        locale: input.locale,
      })
    : [];
  const head = [
    ...(daily ? [daily] : []),
    ...(input.settings.balanceCheck ? [planBalanceCheck()] : []),
    ...budget.notifications,
    ...investments,
  ];
  return {
    notifications: [
      ...head,
      ...bills.slice(0, Math.max(0, MAX_SCHEDULED - head.length)),
    ],
    fired: budget.fired,
  };
}
