export type ParsedSms = {
  /** Major units, e.g. 1234.5 */
  amount: number;
  kind: "expense" | "income";
  merchant: string | null;
  last4: string | null;
  bank: string | null;
  /** YYYY-MM-DD */
  date: string | null;
};

const AMOUNT = /(?:\bRs\.?|\bINR|₹)\s*(\d[\d,]*(?:\.\d+)?)/i;
// "Debit Rs.80" is a payment; "Debit Card" only names the card.
const EXPENSE_WORDS = ["debited", "debit(?!\\s*card)", "spent", "sent", "paid", "withdrawn", "purchase"];
const INCOME_WORDS = ["credited", "credit(?!\\s*(?:card|limit))", "received", "deposited", "refund"];

const BANKS: [RegExp, string][] = [
  [/\bHDFC\b/i, "HDFC"],
  [/\bICICI\b/i, "ICICI"],
  [/\bSBI\b/i, "SBI"],
  [/\bAxis\b/i, "Axis"],
  [/\bKotak\b/i, "Kotak"],
  [/\bIDFC\b/i, "IDFC"],
  [/\bYes\s*Bank\b/i, "Yes Bank"],
  [/\bIndusInd\b/i, "IndusInd"],
  [/\bPNB\b/i, "PNB"],
  [/\bBOB\b/i, "BOB"],
  [/\bFederal\b/i, "Federal"],
  [/\bAU\b/, "AU"],
  [/\bIndian\s+Bank\b/i, "Indian Bank"],
  [/\bIPPB\b|\bIndia\s+Post\s+Payments\b/i, "IPPB"],
  [/\bAirtel\s+Payments?\s+Bank\b/i, "Airtel"],
  [/\bJupiter\b/i, "Jupiter"],
];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const pad = (n: number) => String(n).padStart(2, "0");

function toDateKey(day: number, month: number, year: number): string | null {
  const y = year < 100 ? 2000 + year : year;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(y, month - 1, day);
  if (date.getFullYear() !== y || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${y}-${pad(month)}-${pad(day)}`;
}

function findDate(text: string): string | null {
  const numeric = /\b(\d{1,2})[-/](\d{1,2})[-/](\d{4}|\d{2})\b/.exec(text);
  if (numeric) return toDateKey(Number(numeric[1]), Number(numeric[2]), Number(numeric[3]));
  const named = /\b(\d{1,2})[-\s]([A-Za-z]{3})[A-Za-z]*[-\s,]+(\d{4}|\d{2})\b/.exec(text);
  if (named) {
    const month = MONTHS.indexOf(named[2]!.toLowerCase()) + 1;
    if (month > 0) return toDateKey(Number(named[1]), month, Number(named[3]));
  }
  return null;
}

function findKind(text: string, amountAt: number): "expense" | "income" | null {
  const hits: { at: number; kind: "expense" | "income" }[] = [];
  const scan = (words: string[], kind: "expense" | "income") => {
    for (const word of words) {
      const re = new RegExp(`\\b${word}\\b`, "gi");
      for (let m = re.exec(text); m; m = re.exec(text)) hits.push({ at: m.index, kind });
    }
  };
  scan(EXPENSE_WORDS, "expense");
  scan(INCOME_WORDS, "income");
  if (hits.length === 0) return null;
  const before = hits.filter((h) => h.at < amountAt).sort((a, b) => b.at - a.at);
  if (before.length > 0) return before[0]!.kind;
  return hits.sort((a, b) => a.at - b.at)[0]!.kind;
}

function findLast4(text: string): string | null {
  const patterns = [
    /\b(?:a\/?c|acct|account)\s*(?:no\.?|number)?\s*(?:ending\s*(?:with|in)?\s*)?[:\-]?\s*(?:[xX*]+\s*)?(\d{3,4})\b/i,
    /\bcard\s*(?:no\.?)?\s*(?:ending\s*(?:with|in)?\s*)?[:\-]?\s*(?:[xX*]+\s*)?(\d{3,4})\b/i,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (m) return m[1]!;
  }
  return null;
}

function tidy(raw: string): string | null {
  const cleaned = raw
    .replace(/[._\-/]+/g, " ")
    .replace(/[^A-Za-z0-9&' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || /^\d+$/.test(cleaned)) return null;
  const titled = cleaned
    .split(" ")
    .map((w) => (w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w) ? w[0]! + w.slice(1).toLowerCase() : w))
    .join(" ");
  return titled.slice(0, 40).trim() || null;
}

function findMerchant(text: string, kind: "expense" | "income"): string | null {
  const vpa = /\bto\s+VPA\s+([A-Za-z0-9._\-]+)@/i.exec(text) ?? /\bfrom\s+VPA\s+([A-Za-z0-9._\-]+)@/i.exec(text);
  if (vpa) return tidy(vpa[1]!);
  const upi = (kind === "expense" ? /\bto\s+([A-Za-z0-9._\-]+)@[A-Za-z]/i : /\bfrom\s+([A-Za-z0-9._\-]+)@[A-Za-z]/i).exec(text);
  const upiName = upi ? tidy(upi[1]!) : null;
  if (upiName) return upiName;
  const patterns = [
    /\b(?:trf|transfer)\s+to\s+(.+?)(?:\s+(?:on|Ref|Refno|UPI|via)\b|[.,;]|$)/i,
    /\bto\s+(?!VPA\b|A\/c\b|account\b|your\b|my\b)(.+?)\s+on\b/i,
    /\bat\s+(.+?)(?:\s+on\b|[.,;]|$)/i,
    ...(kind === "expense" ? [/\bto\s+(?!VPA\b|A\/c\b|account\b|your\b|my\b)([A-Za-z][^.,;]*)(?:[.,;]|$)/i] : []),
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (m) {
      const name = tidy(m[1]!);
      if (name) return name;
    }
  }
  const info = /\bInfo:\s*(\S+)/i.exec(text);
  if (info) {
    const part = info[1]!
      .split("/")
      .find((p) => /[A-Za-z]/.test(p) && !/^\d{6}/.test(p) && !/^(UPI|IMPS|NEFT|POS|DR|CR|P2A|P2M|P2P|CREDIT|DEBIT)$/i.test(p));
    const name = part ? tidy(part) : null;
    if (name) return name;
  }
  if (kind === "income") {
    const m = /\bfrom\s+(?!VPA\b|A\/c\b)(.+?)(?:\s+(?:on|Ref|Refno|UPI|via|thru|through|to)\b|[.,;]|$)/i.exec(text);
    if (m) return tidy(m[1]!);
  }
  return null;
}

/** Reads the amount, direction and details out of an Indian bank alert; null when it isn't a transaction. */
export function parseBankSms(text: string): ParsedSms | null {
  if (/\b(?:OTP|one[- ]time password|verification code)\b/i.test(text)) return null;
  const found = AMOUNT.exec(text);
  if (!found) return null;
  const amount = Number(found[1]!.replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(Math.round(amount * 100))) return null;
  const kind = findKind(text, found.index);
  if (!kind) return null;
  return {
    amount,
    kind,
    merchant: findMerchant(text, kind),
    last4: findLast4(text),
    bank: BANKS.find(([re]) => re.test(text))?.[1] ?? null,
    date: findDate(text),
  };
}
