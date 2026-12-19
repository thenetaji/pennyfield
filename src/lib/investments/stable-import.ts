import type { DateKey } from "@pennyfield/dates";

import type { InvestmentPayoutSchedule } from "@/db/schema";
import type { InvestmentInput, ScheduleInput } from "@/db/repos/investments";

export interface StablePayout {
  dateKey: DateKey;
  kind: "interest" | "principal";
  gross: number;
  tds: number;
  net: number;
  reportedPaid?: boolean;
  sale?: boolean;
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
  soldUnits?: number;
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
  const byEvent = new Map<string, StablePayout>();
  for (const p of payouts) {
    if (!(p.gross > 0)) continue;
    const id = `${p.dateKey}|${p.kind}|${p.gross.toFixed(6)}`;
    const seen = byEvent.get(id);
    // One report may know the TDS withheld where another gives only the gross amount.
    const best = !seen || p.tds > seen.tds ? p : seen;
    byEvent.set(id, {
      ...best,
      net: best.gross - best.tds,
      reportedPaid: seen?.reportedPaid || p.reportedPaid,
      sale: seen?.sale || p.sale,
    });
  }
  return [...byEvent.values()].sort(
    (x, y) => x.dateKey.localeCompare(y.dateKey) || x.kind.localeCompare(y.kind),
  );
}

/** Records a sale, preferring the full proceeds when reports quote clean and dirty values. */
function setSell(bond: StableBond, date: DateKey, gross: number, reportedPaid = true) {
  bond.sellDate = !bond.sellDate || date > bond.sellDate ? date : bond.sellDate;
  if (!(gross > 0)) return;
  const at = bond.payouts.findIndex((p) => p.kind === "principal" && p.dateKey === date);
  if (at < 0) {
    bond.payouts.push({ dateKey: date, kind: "principal", gross, tds: 0, net: gross, reportedPaid, sale: true });
  } else {
    const previous = bond.payouts[at]!;
    const amount = previous.reportedPaid && !reportedPaid ? previous.gross : Math.max(gross, previous.gross);
    bond.payouts[at] = { ...previous, gross: amount, net: amount, sale: true, reportedPaid: previous.reportedPaid || reportedPaid };
  }
}

const ISIN_RE = /^IN[A-Z0-9]{10}$/;
const isIsin = (value: string | undefined) => ISIN_RE.test((value ?? "").trim().toUpperCase());
const displayName = (value: string | undefined) =>
  clean(value).replace(/\s+[A-Za-z]{3}'\d{2}$/, "").trim();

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
  const seenSales = new Set<string>();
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
        const upcoming = rows.some((row) => row.some((cell) =>
          /upcoming cash\s*flow/i.test(cell)));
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
          if (type.includes("sell order")) {
            if (upcoming && sell > 0) setSell(bond, date, sell, false);
            continue;
          }
          if (type.includes("sell") && sell > 0) setSell(bond, date, sell, !upcoming);
          if (interest > 0)
            bond.payouts.push({ dateKey: date, kind: "interest", gross: interest, tds, net: interest - tds, reportedPaid: !upcoming });
          if (principal > 0 && !sell)
            bond.payouts.push({ dateKey: date, kind: "principal", gross: principal, tds: 0, net: principal, reportedPaid: !upcoming });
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
        continue;
      }
      const sold = table(rows, "bond name", "sold amount");
      if (sold) {
        for (const row of sold.body) {
          const isin = isinOf(row, sold.cols);
          const date = parseStableDate(cellAt(row, sold.cols, "date"));
          const amount = num(cellAt(row, sold.cols, "sold amount"));
          if (!isin || !date) continue;
          const bond = bondFor(isin, clean(cellAt(row, sold.cols, "bond name")) || isin);
          const units = num(cellAt(row, sold.cols, "no of units") ?? cellAt(row, sold.cols, "no. of units"));
          const key = `${isin}|${date}|${units}|${amount}`;
          if (units && !seenSales.has(key)) {
            seenSales.add(key);
            bond.soldUnits = (bond.soldUnits ?? 0) + units;
          }
          setSell(bond, date, amount ?? 0);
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
  const strongNames = new Set<string>();
  const bondFor = (isin: string, rawName = "", strong = false) => {
    let bond = bonds.get(isin);
    const title = displayName(rawName);
    if (!bond) {
      bond = {
        isin,
        platform: STABLE_PLATFORM,
        name: title || isin,
        issuer: title || isin,
        payouts: [],
      };
      bonds.set(isin, bond);
      if (title && strong) strongNames.add(isin);
      return bond;
    }
    if (title) {
      if (strong) {
        bond.name = bond.issuer = title;
        strongNames.add(isin);
      } else if (!strongNames.has(isin) && bond.name === isin) {
        bond.name = bond.issuer = title;
      }
    }
    return bond;
  };
  // Which report supplied the purchase position; fallback reports only fill when it is missing.
  const positionSource = new Map<string, string>();
  const claimPosition = (isin: string, source: string) => {
    const current = positionSource.get(isin);
    if (!current) {
      positionSource.set(isin, source);
      return true;
    }
    return current === source;
  };
  const seenBuys = new Set<string>();
  const seenSales = new Set<string>();
  const seenFallbackBuys = new Set<string>();
  const seenCapitalBuys = new Set<string>();
  const priced = new Map<string, { units: number; cost: number }>();
  const addPrice = (isin: string, bond: StableBond, units: number | undefined, price: number | undefined) => {
    if (units === undefined || units <= 0 || price === undefined) return;
    const before = priced.get(isin) ?? { units: 0, cost: 0 };
    const next = { units: before.units + units, cost: before.cost + price * units };
    priced.set(isin, next);
    bond.price = next.cost / next.units;
  };
  const pushInterest = (bond: StableBond, date: DateKey, gross: number, tds = 0, reportedPaid = true) => {
    if (gross > 0)
      bond.payouts.push({ dateKey: date, kind: "interest", gross, tds, net: gross - tds, reportedPaid });
  };
  const pushPrincipal = (bond: StableBond, date: DateKey, gross: number, reportedPaid = true) => {
    if (gross > 0)
      bond.payouts.push({ dateKey: date, kind: "principal", gross, tds: 0, net: gross, reportedPaid });
  };

  /** Buy/Sell transaction tables in the consolidated investment report. */
  const scanTransactions = (rows: string[][]) => {
    for (let h = 0; h < rows.length; h++) {
      const keys = (rows[h] ?? []).map(headerKey);
      if (!(keys.includes("date") && keys.includes("isin") && keys.includes("transaction type"))) continue;
      if (!keys.some((k) => k.startsWith("quantity"))) continue;
      const cols = columns(rows[h]!);
      for (let i = h + 1; i < rows.length; i++) {
        const row = rows[i] ?? [];
        const date = parseStableDate(cellAt(row, cols, "date"));
        if (!date) break;
        const isin = (cellAt(row, cols, "isin") ?? "").trim().toUpperCase();
        if (!isIsin(isin)) break;
        const type = lower(cellAt(row, cols, "transaction type"));
        if (type.startsWith("buy")) {
          const bond = bondFor(isin, cellAt(row, cols, "bond name"), true);
          positionSource.set(isin, "investment");
          const units = num(cellAt(row, cols, "quantity (units)"));
          const invested = num(cellAt(row, cols, "invested amount (inr)"));
          const id = `${isin}|${date}|${units}|${invested}`;
          if (seenBuys.has(id)) continue;
          seenBuys.add(id);
          // A second buy of the same ISIN adds to the position.
          bond.buyDate = bond.buyDate && bond.buyDate < date ? bond.buyDate : date;
          if (units !== undefined) bond.units = (bond.units ?? 0) + units;
          if (invested !== undefined) bond.invested = (bond.invested ?? 0) + invested;
          addPrice(isin, bond, units, num(cellAt(row, cols, "price / unit (inr)")));
          const accrued = num(cellAt(row, cols, "accrued at buy (inr)"));
          if (accrued !== undefined) bond.accrued = (bond.accrued ?? 0) + accrued;
          bond.ytm = num(cellAt(row, cols, "ytm (%)")) ?? bond.ytm;
          bond.faceValue = num(cellAt(row, cols, "face value (inr)")) ?? bond.faceValue;
        } else if (type.startsWith("sell")) {
          const bond = bondFor(isin, cellAt(row, cols, "bond name"), true);
          const price = num(cellAt(row, cols, "price / unit (inr)"));
          const units = num(cellAt(row, cols, "quantity (units)"));
          const amount =
            num(cellAt(row, cols, "total value (inr)")) ??
            (price !== undefined && units !== undefined ? price * units : undefined);
          if (amount !== undefined) {
            const key = `${isin}|${date}|${units}|${amount}`;
            if (units && !seenSales.has(key)) {
              seenSales.add(key);
              bond.soldUnits = (bond.soldUnits ?? 0) + units;
            }
            setSell(bond, date, amount);
          }
        }
      }
    }
  };

  /** Current holdings: maturity, and units when no transaction report gave them. */
  const scanHoldings = (rows: string[][]) => {
    for (let h = 0; h < rows.length; h++) {
      const keys = (rows[h] ?? []).map(headerKey);
      if (!(keys.includes("isin") && keys.includes("security name") && keys.includes("maturity"))) continue;
      const cols = columns(rows[h]!);
      for (let i = h + 1; i < rows.length; i++) {
        const row = rows[i] ?? [];
        const isin = (cellAt(row, cols, "isin") ?? "").trim().toUpperCase();
        if (!isIsin(isin)) break;
        const maturity = parseStableDate(cellAt(row, cols, "maturity"));
        if (!maturity) continue;
        const bond = bondFor(isin, cellAt(row, cols, "security name"), true);
        bond.maturityDate = maturity;
        if (bond.units === undefined) {
          const units = num(
            cellAt(row, cols, "current balance (units)") ?? cellAt(row, cols, "units"),
          );
          if (units !== undefined) bond.units = units;
        }
      }
    }
  };

  /** Upcoming cashflow: the issuer/platform schedule from the report date onward. */
  const scanUpcoming = (rows: string[][]) => {
    for (let h = 0; h < rows.length; h++) {
      const keys = (rows[h] ?? []).map(headerKey);
      if (!(keys.includes("date") && keys.includes("bond name") && keys.includes("isin") &&
        keys.includes("payout type"))) continue;
      const cols = columns(rows[h]!);
      for (let i = h + 1; i < rows.length; i++) {
        const row = rows[i] ?? [];
        const date = parseStableDate(cellAt(row, cols, "date") ?? row[0]);
        if (!date) break;
        const isin = (cellAt(row, cols, "isin") ?? "").trim().toUpperCase();
        if (!isIsin(isin)) break;
        const bond = bondFor(isin, cellAt(row, cols, "bond name"));
        const type = lower(cellAt(row, cols, "payout type"));
        const principal = num(cellAt(row, cols, "principal (inr)")) ?? 0;
        const interest = num(cellAt(row, cols, "interest before tds (inr)")) ?? 0;
        const tds = num(cellAt(row, cols, "tds (inr)")) ?? 0;
        if (type === "auto-sell") {
          setSell(bond, date, principal, false);
          pushInterest(bond, date, interest, tds, false);
        } else {
          pushInterest(bond, date, interest, tds, false);
          if (type !== "interest") pushPrincipal(bond, date, principal, false);
        }
      }
    }
  };

  /** Payout summaries in the investment and interest-payout reports. */
  const scanPayouts = (rows: string[][]) => {
    for (let h = 0; h < rows.length; h++) {
      const keys = (rows[h] ?? []).map(headerKey);
      const hasIsin = keys.some((k) => k === "isin" || k.startsWith("isin "));
      const hasPrincipal = keys.includes("principal repaid") || keys.includes("principal paid");
      const hasInterest = keys.some((k) => k.startsWith("interest before tds") || k === "interest paid");
      if (!(keys.includes("date") && keys.includes("bond name") && hasIsin &&
        hasPrincipal && hasInterest)) continue;
      const cols = columns(rows[h]!);
      for (let i = h + 1; i < rows.length; i++) {
        const row = rows[i] ?? [];
        const date = parseStableDate(cellAt(row, cols, "date"));
        if (!date) break;
        const isin = (
          cellAt(row, cols, "isin code") ?? cellAt(row, cols, "isin") ?? ""
        ).trim().toUpperCase();
        if (!isIsin(isin)) break;
        const type = lower(cellAt(row, cols, "type"));
        if (type && !(type.startsWith("interest") || type.startsWith("principal") ||
          type.includes("maturity"))) continue;
        const bond = bondFor(isin, cellAt(row, cols, "bond name"));
        const principal =
          num(cellAt(row, cols, "principal repaid (inr)")) ??
          num(cellAt(row, cols, "principal paid (inr)")) ?? 0;
        const interest =
          num(cellAt(row, cols, "interest before tds (inr)")) ??
          num(cellAt(row, cols, "interest paid (inr)")) ?? 0;
        const tds =
          num(cellAt(row, cols, "tds deducted (inr)")) ??
          num(cellAt(row, cols, "tds (inr)")) ?? 0;
        pushInterest(bond, date, interest, tds);
        pushPrincipal(bond, date, principal);
      }
    }
  };

  /** Per-bond cashflow sheets: purchase lots, interest received and sale proceeds. */
  const scanCashflowReturns = (rows: string[][]) => {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] ?? [];
      if (headerKey(row[0]) !== "isin" || !isIsin(row[1])) continue;
      if (row.filter((c) => c.trim()).length > 2) continue;
      const isin = row[1]!.trim().toUpperCase();
      let bondName = "";
      let issuer = "";
      let ytm: number | undefined;
      let h = i + 1;
      for (; h < rows.length; h++) {
        const r = rows[h] ?? [];
        const keys = r.map(headerKey);
        if (keys.includes("date") && keys.includes("transaction") &&
          keys.some((k) => k.startsWith("amount"))) break;
        const key = headerKey(r[0]);
        if (key === "bond") bondName = clean(r[1]);
        else if (key === "issuer") issuer = clean(r[1]);
        else if (key.startsWith("weighted avg ytm")) {
          const v = num((r[1] ?? "").replace("%", ""));
          if (v !== undefined) ytm = v <= 1 ? v * 100 : v;
        }
      }
      if (h >= rows.length) {
        i = h;
        continue;
      }
      const cols = columns(rows[h]!);
      const purchases: { date: DateKey; amount: number }[] = [];
      const sales: { date: DateKey; amount: number }[] = [];
      const payouts: StablePayout[] = [];
      let j = h + 1;
      for (; j < rows.length; j++) {
        const r = rows[j] ?? [];
        const date = parseStableDate(cellAt(r, cols, "date") ?? r[0]);
        if (!date) break;
        const type = lower(cellAt(r, cols, "transaction") ?? r[1]);
        const amount = num(cellAt(r, cols, "amount (inr)") ?? r[2]);
        if (amount === undefined) continue;
        if (type.includes("purchase")) {
          purchases.push({ date, amount: Math.abs(amount) });
        } else if (type.includes("interest received")) {
          payouts.push({ dateKey: date, kind: "interest", gross: amount, tds: 0, net: amount, reportedPaid: true });
        } else if (type.includes("principal received")) {
          if (type.includes("sold")) sales.push({ date, amount });
          else payouts.push({ dateKey: date, kind: "principal", gross: amount, tds: 0, net: amount, reportedPaid: true });
        }
      }
      i = j - 1;
      const bond = bondFor(isin, bondName || issuer || isin);
      if (issuer && bond.issuer === isin) bond.issuer = issuer;
      if (ytm !== undefined) bond.ytm ??= ytm;
      if (claimPosition(isin, "cashflow")) {
        for (const p of purchases) {
          const id = `${isin}|${p.date}|${p.amount}`;
          if (seenFallbackBuys.has(id)) continue;
          seenFallbackBuys.add(id);
          bond.buyDate = bond.buyDate && bond.buyDate < p.date ? bond.buyDate : p.date;
          bond.invested = (bond.invested ?? 0) + p.amount;
        }
        if (bond.invested && bond.units && bond.price === undefined)
          bond.price = bond.invested / bond.units;
      }
      for (const s of sales) setSell(bond, s.date, s.amount);
      bond.payouts.push(...payouts);
    }
  };

  /** Realised capital gains report: sold positions with purchase and exit values. */
  const scanCapitalGains = (rows: string[][]) => {
    for (let h = 0; h < rows.length; h++) {
      const keys = (rows[h] ?? []).map(headerKey);
      if (!(keys.includes("isin") && keys.includes("bond name") &&
        keys.includes("purchase date") && keys.includes("exit date"))) continue;
      const cols = columns(rows[h]!);
      for (let i = h + 1; i < rows.length; i++) {
        const row = rows[i] ?? [];
        const isin = (cellAt(row, cols, "isin") ?? "").trim().toUpperCase();
        if (!isIsin(isin)) break;
        const purchase = parseStableDate(cellAt(row, cols, "purchase date"));
        const exit = parseStableDate(cellAt(row, cols, "exit date"));
        const bond = bondFor(isin, cellAt(row, cols, "bond name"));
        if (purchase && claimPosition(isin, "capital_gains")) {
          const qty = num(cellAt(row, cols, "qty"));
          const invested = num(cellAt(row, cols, "investment amount (inr)"));
          const id = `${isin}|${purchase}|${qty}|${invested}`;
          if (!seenCapitalBuys.has(id)) {
            seenCapitalBuys.add(id);
            bond.buyDate = bond.buyDate && bond.buyDate < purchase ? bond.buyDate : purchase;
            if (invested !== undefined) bond.invested = (bond.invested ?? 0) + invested;
            if (qty !== undefined) bond.units = (bond.units ?? 0) + qty;
            const accrued = num(cellAt(row, cols, "accrued interest (inr)"));
            if (accrued !== undefined) bond.accrued = (bond.accrued ?? 0) + accrued;
            const cleanCost = num(cellAt(row, cols, "cost @ clean price (inr)"));
            const perUnit =
              cleanCost !== undefined && qty !== undefined && qty > 0
                ? cleanCost / qty
                : invested !== undefined && accrued !== undefined &&
                    qty !== undefined && qty > 0
                  ? (invested - accrued) / qty
                  : undefined;
            if (perUnit !== undefined) addPrice(isin, bond, qty, perUnit);
          }
        }
        const exitValue = num(cellAt(row, cols, "exit value (inr)"));
        const event = lower(cellAt(row, cols, "event type"));
        if (exit && exitValue !== undefined && (!event || event.includes("sell")))
          setSell(bond, exit, exitValue);
        else if (exit && exitValue !== undefined && (event.includes("maturity") || event.includes("payout")))
          pushPrincipal(bond, exit, exitValue);
      }
    }
  };

  for (const workbook of sheets)
    for (const rows of workbook) {
      scanTransactions(rows);
      scanHoldings(rows);
      scanUpcoming(rows);
      scanPayouts(rows);
    }
  for (const workbook of sheets)
    for (const rows of workbook) {
      scanCashflowReturns(rows);
      scanCapitalGains(rows);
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
    .map((p) => p.dateKey)
    .filter((date) => date > bond.buyDate!);
  const redemption = bond.payouts.find((p) => p.kind === "principal");
  const maturityDate = bond.maturityDate && bond.maturityDate >= bond.buyDate
    ? bond.maturityDate : null;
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
    rate: bond.ytm !== undefined && bond.ytm >= 0 ? bond.ytm : null,
    payout: bond.frequency ?? payoutSchedule(interestDates),
    buyDate: bond.buyDate,
    maturityDate,
    firstPayoutDate: interestDates[0] ?? null,
    couponAmount: null,
    redemptionAmount: redemption ? minor(redemption.gross) : null,
    units: bond.units && bond.units > 0 ? bond.units : null,
    faceValue: bond.faceValue && minor(bond.faceValue) > 0 ? minor(bond.faceValue) : null,
    cleanPrice: bond.price && minor(bond.price) > 0 ? minor(bond.price) : null,
    accruedAtBuy: bond.accrued != null ? minor(bond.accrued) : null,
  };
  return { input, schedule };
}
