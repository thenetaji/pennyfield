import type { DateKey } from "@pennyfield/dates";

import type { InvestmentPayoutSchedule } from "@/db/schema";
import type { InvestmentInput, ScheduleInput } from "@/db/repos/investments";

export interface StablePayout {
  dateKey: DateKey;
  kind: "interest" | "principal";
  gross: number;
  tds: number;
  net: number;
}

export interface StableBond {
  isin: string;
  platform: string;
  name: string;
  issuer: string;
  buyDate?: DateKey;
  units?: number;
  ytm?: number;
  /** Major units. */
  invested?: number;
  faceValue?: number;
  /** Major units per unit, clean price; unit-weighted over buys. */
  price?: number;
  /** Major units; signed, positive was paid to the seller. */
  accrued?: number;
  maturityDate?: DateKey;
  sellDate?: DateKey;
  /** The platform's stated interest frequency, when it gives one. */
  frequency?: InvestmentPayoutSchedule;
  payouts: StablePayout[];
}

const FREQUENCIES: Record<string, InvestmentPayoutSchedule> = {
  monthly: "monthly",
  quarterly: "quarterly",
  "half yearly": "half_yearly",
  "semi annually": "half_yearly",
  yearly: "yearly",
  annually: "yearly",
  "at maturity": "at_maturity",
};

/** Drops repeats of the same payout, from overlapping or twice-picked reports. */
function uniquePayouts(payouts: StablePayout[]): StablePayout[] {
  const seen = new Set<string>();
  return payouts
    .filter((p) => p.gross > 0)
    .filter((p) => {
      const id = `${p.dateKey}|${p.kind}|${p.gross}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .sort((x, y) => x.dateKey.localeCompare(y.dateKey) || x.kind.localeCompare(y.kind));
}

export const STABLE_PLATFORM = "Stable Bonds";
export const WINT_PLATFORM = "Wint Wealth";

const MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

const pad = (n: number) => String(n).padStart(2, "0");

function dayKey(year: number, month: number, day: number): DateKey | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;
  return `${year}-${pad(month)}-${pad(day)}` as DateKey;
}

export function parseStableDate(cell: string | undefined): DateKey | null {
  const raw = (cell ?? "").trim();
  if (!raw) return null;
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (iso) return iso[1] as DateKey;
  // Some exports append a time ("Nov 25, 2026, 12:00:00 AM").
  const text = raw.replace(/,?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?$/i, "").trim();
  if (/^\d+(\.\d+)?$/.test(text)) {
    const serial = Math.floor(Number(text));
    if (serial < 20000 || serial > 80000) return null;
    return new Date((serial - 25569) * 86_400_000)
      .toISOString()
      .slice(0, 10) as DateKey;
  }
  const monthFirst = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(text);
  if (monthFirst) {
    const month = MONTHS.indexOf(monthFirst[1].slice(0, 3).toLowerCase());
    if (month < 0) return null;
    return dayKey(Number(monthFirst[3]), month + 1, Number(monthFirst[2]));
  }
  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})$/.exec(text);
  if (dayFirst) {
    const month = MONTHS.indexOf(dayFirst[2].slice(0, 3).toLowerCase());
    if (month < 0) return null;
    return dayKey(Number(dayFirst[3]), month + 1, Number(dayFirst[1]));
  }
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (dmy) return dayKey(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
  const ymd = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(text);
  if (ymd) return dayKey(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  return null;
}

function num(cell: string | undefined): number | undefined {
  const n = Number((cell ?? "").replace(/,/g, "").trim());
  return (cell ?? "").trim() !== "" && Number.isFinite(n) ? n : undefined;
}

const lower = (s: string | undefined) => (s ?? "").trim().toLowerCase();

const headerKey = (h: string | undefined) =>
  lower(h).replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();

function columns(header: string[]): Map<string, number> {
  const map = new Map<string, number>();
  header.forEach((h, i) => {
    const key = lower(h);
    if (key && !map.has(key)) map.set(key, i);
    const base = headerKey(h);
    if (base && !map.has(base)) map.set(base, i);
  });
  return map;
}

function cellAt(row: string[], cols: Map<string, number>, name: string) {
  const i = cols.get(name) ?? cols.get(headerKey(name));
  return i === undefined ? undefined : row[i];
}

type Kind = "investment" | "holdings" | "cashflow";

function reportKind(rows: string[][]): Kind | null {
  const head = rows.slice(0, 40);
  for (const row of head) {
    for (const cell of row) {
      const title = headerKey(cell);
      if (title === "consolidated investment report") return "investment";
      if (title === "holdings report") return "holdings";
      if (title === "upcoming cashflow") return "cashflow";
    }
  }
  const headers = head.map((r) => r.map(headerKey));
  if (headers.some((r) => r.includes("date") && r.includes("isin") && r.includes("transaction type"))) return "investment";
  if (headers.some((r) => r.includes("isin") && r.includes("security name"))) return "holdings";
  if (headers.some((r) => r.includes("date") && r.includes("payout type") && r.includes("isin"))) return "cashflow";
  return null;
}

/** Rows after the first header row containing both `first` and `also`. */
function table(rows: string[][], first: string, also: string) {
  const at = rows.findIndex((r) => {
    const cells = r.map(headerKey);
    return cells.includes(first) && cells.includes(also);
  });
  if (at < 0) return null;
  return { cols: columns(rows[at]), body: rows.slice(at + 1) };
}

/** Stable Bonds and Wint Wealth reports, in any mix of workbooks. */
export function parseBondReports(sheets: string[][][][]): StableBond[] {
  const wint = sheets.filter(isWint);
  const stable = sheets.filter((b) => !isWint(b));
  return [...parseStableReports(stable), ...parseWintReport(wint)];
}

const isWint = (book: string[][][]) =>
  book.some((rows) =>
    rows.slice(0, 40).some(
      (r) =>
        r.some((c) => headerKey(c).includes("wint wealth")) ||
        (r.some((c) => headerKey(c) === "date of investment") &&
          r.some((c) => headerKey(c) === "bond name")) ||
        (r.some((c) => headerKey(c) === "transactiontype") &&
          r.some((c) => headerKey(c) === "name of bond")),
    ),
  );

/** Wint's master report: one workbook with investment, cashflow and holding sheets. */
export function parseWintReport(books: string[][][][]): StableBond[] {
  const bonds = new Map<string, StableBond>();
  const bondFor = (isin: string, name: string) => {
    let bond = bonds.get(isin);
    if (!bond) {
      bond = { isin, platform: WINT_PLATFORM, name, issuer: name, payouts: [] };
      bonds.set(isin, bond);
    }
    return bond;
  };
  const isinOf = (row: string[], cols: Map<string, number>) => {
    const isin = (cellAt(row, cols, "isin") ?? "").trim().toUpperCase();
    return /^IN[A-Z0-9]{10}$/.test(isin) ? isin : "";
  };
  const seenBuys = new Set<string>();
  for (const book of books)
    for (const rows of book) {
      const buys = table(rows, "bond name", "date of investment");
      if (buys) {
        for (const row of buys.body) {
          const isin = isinOf(row, buys.cols);
          const date = parseStableDate(cellAt(row, buys.cols, "date of investment"));
          if (!isin || !date) continue;
          const units = num(cellAt(row, buys.cols, "no. of units"));
          const invested = num(cellAt(row, buys.cols, "invested amount"));
          // The same buy can sit in two downloaded reports.
          const id = `${isin}|${date}|${units}|${invested}`;
          if (seenBuys.has(id)) continue;
          seenBuys.add(id);
          const bond = bondFor(isin, clean(cellAt(row, buys.cols, "bond name")) || isin);
          bond.buyDate = bond.buyDate && bond.buyDate < date ? bond.buyDate : date;
          if (units !== undefined) bond.units = (bond.units ?? 0) + units;
          if (invested !== undefined) bond.invested = (bond.invested ?? 0) + invested;
          const face = num(cellAt(row, buys.cols, "face value"));
          if (face !== undefined && units) bond.faceValue = face / units;
          if (invested !== undefined && units) bond.price = (bond.invested ?? 0) / (bond.units ?? 1);
          bond.ytm = num((cellAt(row, buys.cols, "xirr") ?? "").replace("%", "")) ?? bond.ytm;
          const maturity = parseStableDate(cellAt(row, buys.cols, "maturity date"));
          if (maturity) bond.maturityDate = maturity;
          bond.frequency =
            FREQUENCIES[lower(cellAt(row, buys.cols, "frequency of interest payment")).replace(/-/g, " ")] ??
            bond.frequency;
        }
        continue;
      }
      const flows = table(rows, "name of bond", "transactiontype");
      if (flows) {
        for (const row of flows.body) {
          const isin = isinOf(row, flows.cols);
          const date = parseStableDate(cellAt(row, flows.cols, "date"));
          if (!isin || !date) continue;
          const bond = bondFor(isin, clean(cellAt(row, flows.cols, "name of bond")) || isin);
          const type = lower(cellAt(row, flows.cols, "transactiontype"));
          const principal = num(cellAt(row, flows.cols, "principal repaid")) ?? 0;
          const interest = num(cellAt(row, flows.cols, "interest paid (before tds deduction)")) ?? 0;
          const tds = num(cellAt(row, flows.cols, "tds")) ?? 0;
          const sell = num(cellAt(row, flows.cols, "sell value")) ?? 0;
          if (type.includes("sell") && sell > 0) {
            bond.sellDate = date;
            bond.payouts.push({ dateKey: date, kind: "principal", gross: sell, tds: 0, net: sell });
          }
          if (interest > 0)
            bond.payouts.push({ dateKey: date, kind: "interest", gross: interest, tds, net: interest - tds });
          if (principal > 0)
            bond.payouts.push({ dateKey: date, kind: "principal", gross: principal, tds: 0, net: principal });
        }
        continue;
      }
      const held = table(rows, "name of bond", "ytm");
      if (held) {
        for (const row of held.body) {
          const isin = isinOf(row, held.cols);
          if (!isin) continue;
          const bond = bondFor(isin, clean(cellAt(row, held.cols, "name of bond")) || isin);
          bond.ytm = bond.ytm ?? num(cellAt(row, held.cols, "ytm"));
          bond.units = bond.units ?? num(cellAt(row, held.cols, "units"));
          bond.invested = bond.invested ?? num(cellAt(row, held.cols, "total invested"));
          // Holding maturity is the sell date when a sell order is placed; keep the issuer's from the buy sheet.
          const maturity = parseStableDate(cellAt(row, held.cols, "maturity date"));
          if (maturity && !bond.maturityDate) bond.maturityDate = maturity;
          bond.frequency ??=
            FREQUENCIES[lower(cellAt(row, held.cols, "interest repayment type")).replace(/-/g, " ")];
        }
      }
    }
  return [...bonds.values()].map((b) => ({
    ...b,
    payouts: uniquePayouts(b.payouts),
  }));
}

const clean = (cell: string | undefined) => (cell ?? "").replace(/\s+/g, " ").trim();

export function parseStableReports(sheets: string[][][][]): StableBond[] {
  const bonds = new Map<string, StableBond>();
  const bondFor = (isin: string, name: string) => {
    let bond = bonds.get(isin);
    if (!bond) {
      bond = { isin, platform: STABLE_PLATFORM, name, issuer: name, payouts: [] };
      bonds.set(isin, bond);
    }
    return bond;
  };
  const named = new Set<string>();
  const priced = new Map<string, { units: number; cost: number }>();

  for (const workbook of sheets) {
    for (const rows of workbook) {
      const kind = reportKind(rows);
      if (kind === "investment") {
        const t = table(rows, "date", "isin");
        if (!t) continue;
        for (const row of t.body) {
          const isin = (cellAt(row, t.cols, "isin") ?? "").trim();
          const date = parseStableDate(cellAt(row, t.cols, "date"));
          if (!isin || !date) continue;
          if (!lower(cellAt(row, t.cols, "transaction type")).startsWith("buy")) continue;
          const bond = bondFor(isin, (cellAt(row, t.cols, "bond name") ?? "").trim() || isin);
          const title = (cellAt(row, t.cols, "bond name") ?? "").trim();
          if (title) {
            bond.name = bond.issuer = title;
            named.add(isin);
          }
          // A second buy of the same ISIN adds to the position.
          bond.buyDate = bond.buyDate && bond.buyDate < date ? bond.buyDate : date;
          const units = num(cellAt(row, t.cols, "quantity (units)"));
          const invested = num(cellAt(row, t.cols, "invested amount (inr)"));
          if (units !== undefined) bond.units = (bond.units ?? 0) + units;
          if (invested !== undefined) bond.invested = (bond.invested ?? 0) + invested;
          const price = num(cellAt(row, t.cols, "price / unit (inr)"));
          const accrued = num(cellAt(row, t.cols, "accrued at buy (inr)"));
          if (price !== undefined && units !== undefined && units > 0) {
            const before = priced.get(isin) ?? { units: 0, cost: 0 };
            const next = { units: before.units + units, cost: before.cost + price * units };
            priced.set(isin, next);
            bond.price = next.cost / next.units;
          }
          if (accrued !== undefined) bond.accrued = (bond.accrued ?? 0) + accrued;
          bond.ytm = num(cellAt(row, t.cols, "ytm (%)")) ?? bond.ytm;
          bond.faceValue = num(cellAt(row, t.cols, "face value (inr)")) ?? bond.faceValue;
        }
      } else if (kind === "holdings") {
        const t = table(rows, "isin", "security name");
        if (!t) continue;
        for (const row of t.body) {
          const isin = (cellAt(row, t.cols, "isin") ?? "").trim();
          const maturity = parseStableDate(cellAt(row, t.cols, "maturity"));
          if (!isin || !maturity) continue;
          const security = (cellAt(row, t.cols, "security name") ?? "")
            .replace(/\s+[A-Za-z]{3}'\d{2}$/, "")
            .trim();
          const bond = bondFor(isin, security || isin);
          if (!named.has(isin) && security) bond.name = bond.issuer = security;
          bond.maturityDate = maturity;
        }
      } else if (kind === "cashflow") {
        const t = table(rows, "date", "payout type");
        if (!t) continue;
        for (const row of t.body) {
          const date = parseStableDate(cellAt(row, t.cols, "date") ?? row[0]);
          if (!date) break;
          const isin = (cellAt(row, t.cols, "isin") ?? "").trim();
          if (!isin) continue;
          const bond = bondFor(isin, (cellAt(row, t.cols, "bond name") ?? "").trim() || isin);
          const type = lower(cellAt(row, t.cols, "payout type"));
          const principal = num(cellAt(row, t.cols, "principal (inr)")) ?? 0;
          const interest = num(cellAt(row, t.cols, "interest before tds (inr)")) ?? 0;
          const tds = num(cellAt(row, t.cols, "tds (inr)")) ?? 0;
          if (type === "auto-sell") bond.sellDate = date;
          if (type === "interest" || interest > 0)
            bond.payouts.push({ dateKey: date, kind: "interest", gross: interest, tds, net: interest - tds });
          if (type !== "interest" && principal > 0)
            bond.payouts.push({ dateKey: date, kind: "principal", gross: principal, tds: 0, net: principal });
        }
      }
    }
  }

  return [...bonds.values()].map((b) => ({
    ...b,
    payouts: uniquePayouts(b.payouts),
  }));
}

function dayNumber(key: string): number {
  return Date.parse(`${key}T00:00:00Z`) / 86_400_000;
}

function payoutSchedule(dates: string[]): InvestmentPayoutSchedule {
  if (dates.length < 2) return "cumulative";
  const gaps = dates.slice(1).map((d, i) => dayNumber(d) - dayNumber(dates[i]));
  const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const options: [InvestmentPayoutSchedule, number][] = [
    ["monthly", 30.4],
    ["quarterly", 91.3],
    ["half_yearly", 182.6],
    ["yearly", 365],
  ];
  return options.reduce((best, o) =>
    Math.abs(o[1] - avg) < Math.abs(best[1] - avg) ? o : best,
  )[0];
}

export type StablePlan =
  | { input: InvestmentInput; schedule: ScheduleInput[] }
  | { skipped: "missing_amount" };

export function toInvestmentPlan(
  bond: StableBond,
  opts: { digits: number },
): StablePlan {
  if (!bond.invested || bond.invested <= 0 || !bond.buyDate)
    return { skipped: "missing_amount" };
  const scale = 10 ** opts.digits;
  const minor = (v: number) => Math.round(v * scale);
  const interestDates = bond.payouts
    .filter((p) => p.kind === "interest")
    .map((p) => p.dateKey);
  const redemption = bond.payouts.find((p) => p.kind === "principal");
  const maturityDate = bond.sellDate ?? bond.maturityDate ?? null;
  const early =
    bond.sellDate && bond.maturityDate && bond.sellDate < bond.maturityDate;
  const schedule: ScheduleInput[] = bond.payouts
    .filter((p) => minor(p.gross) > 0)
    .map((p) => ({ dateKey: p.dateKey, kind: p.kind, amount: minor(p.gross) }));
  const input: InvestmentInput = {
    name: bond.name,
    type: "bond",
    issuer: bond.issuer,
    platform: bond.platform,
    reference: bond.isin,
    listed: true,
    amount: minor(bond.invested),
    rate: bond.ytm ?? null,
    payout: bond.frequency ?? payoutSchedule(interestDates),
    buyDate: bond.buyDate,
    maturityDate,
    firstPayoutDate: interestDates[0] ?? null,
    couponAmount: null,
    redemptionAmount: redemption ? minor(redemption.gross) : null,
    units: bond.units ?? null,
    faceValue: bond.faceValue != null ? minor(bond.faceValue) : null,
    cleanPrice: bond.price != null ? minor(bond.price) : null,
    accruedAtBuy: bond.accrued != null ? minor(bond.accrued) : null,
    ...(early ? { note: `Matures ${bond.maturityDate}` } : {}),
  };
  return { input, schedule };
}
