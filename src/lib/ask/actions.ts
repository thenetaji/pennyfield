/** Changes Ask may suggest. Gemini only proposes; nothing is written until the person taps Save on the card. */

export type EntryKind = "expense" | "income" | "lent" | "borrowed";

export type Proposal =
  | {
      type: "add";
      kind: EntryKind;
      /** Major units, e.g. 450 for ₹450. */
      amount: number;
      title: string;
      category?: string;
      account?: string;
      person?: string;
      date: string;
      note?: string;
    }
  | {
      type: "edit";
      id: string;
      /** What the entry looked like, so the card can show before and after. */
      was?: string;
      amount?: number;
      title?: string;
      category?: string;
      account?: string;
      date?: string;
      note?: string;
    }
  | { type: "delete"; id: string; was?: string }
  | {
      type: "investment";
      name: string;
      investmentType: "fd" | "bond" | "gsec" | "tbill" | "other";
      amount: number;
      rate?: number;
      buyDate: string;
      maturityDate?: string;
      payout: "monthly" | "quarterly" | "half_yearly" | "yearly" | "cumulative" | "at_maturity";
      platform?: string;
      account?: string;
    };

export type ProposalState = "pending" | "saved" | "skipped" | "failed";
export type ProposalItem = { proposal: Proposal; state: ProposalState; error?: string; doneId?: string };

const DATE = { type: "string", description: "YYYY-MM-DD." };

export const ACTION_DECLARATIONS = [
  {
    name: "propose_entries",
    description:
      "Suggest one or more new entries: spending, income, money lent to or borrowed from a person. The user sees a card per entry and taps Save. Use for 'add', 'spent', 'got paid', and for every line read from a receipt, screenshot or statement.",
    parameters: {
      type: "object",
      properties: {
        entries: {
          type: "array",
          items: {
            type: "object",
            properties: {
              kind: { type: "string", enum: ["expense", "income", "lent", "borrowed"] },
              amount: { type: "number", description: "In rupees, e.g. 450." },
              title: { type: "string", description: "Payee or what it was, short, e.g. Swiggy." },
              category: { type: "string", description: "One of the category names. Leave out if unsure." },
              account: { type: "string", description: "One of the account names. Leave out for the usual one." },
              person: { type: "string", description: "For lent and borrowed: the person's name." },
              date: DATE,
              note: { type: "string" },
            },
            required: ["kind", "amount", "title", "date"],
          },
        },
      },
      required: ["entries"],
    },
  },
  {
    name: "propose_edit",
    description:
      "Suggest changing an existing entry. Find its id with the entries tool first. Only give the fields that change.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string" },
        was: { type: "string", description: "The entry as it is now, e.g. 'Swiggy ₹400 on 2026-12-05'." },
        amount: { type: "number" },
        title: { type: "string" },
        category: { type: "string" },
        account: { type: "string" },
        date: DATE,
        note: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "propose_delete",
    description: "Suggest deleting entries. Find ids with the entries tool first. The user must confirm.",
    parameters: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: { id: { type: "string" }, was: { type: "string", description: "e.g. 'Swiggy ₹400 on 2026-12-05'." } },
            required: ["id"],
          },
        },
      },
      required: ["items"],
    },
  },
  {
    name: "propose_investment",
    description: "Suggest adding a fixed deposit or bond, e.g. read from a screenshot of a bond or FD app.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Issuer or bank, e.g. UGRO Capital." },
        investmentType: { type: "string", enum: ["fd", "bond", "gsec", "tbill", "other"] },
        amount: { type: "number", description: "Rupees invested." },
        rate: { type: "number", description: "Yearly rate or yield in percent." },
        buyDate: DATE,
        maturityDate: DATE,
        payout: {
          type: "string",
          enum: ["monthly", "quarterly", "half_yearly", "yearly", "cumulative", "at_maturity"],
        },
        platform: { type: "string", description: "e.g. Stable Money, Wint Wealth, bank name." },
        account: { type: "string", description: "Account the money left from, if said." },
      },
      required: ["name", "investmentType", "amount", "buyDate", "payout"],
    },
  },
] as const;

export const isActionTool = (name: string) => name.startsWith("propose_");

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v.replace(/[,₹\s]/g, "")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
};
const day = (v: unknown, today: string) => {
  const s = str(v);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : today;
};
const KINDS = ["expense", "income", "lent", "borrowed"] as const;
const PAYOUTS = ["monthly", "quarterly", "half_yearly", "yearly", "cumulative", "at_maturity"] as const;
const TYPES = ["fd", "bond", "gsec", "tbill", "other"] as const;

/** Turns a model's call into checked proposals; anything malformed is dropped. */
export function readProposals(name: string, args: Record<string, unknown>, today: string): Proposal[] {
  switch (name) {
    case "propose_entries": {
      const list = Array.isArray(args.entries) ? (args.entries as Record<string, unknown>[]) : [];
      return list.flatMap((e): Proposal[] => {
        const amount = num(e.amount);
        const kind = KINDS.find((k) => k === e.kind) ?? "expense";
        if (!amount || amount <= 0) return [];
        return [
          {
            type: "add",
            kind,
            amount: Math.abs(amount),
            title: str(e.title) ?? "",
            category: str(e.category),
            account: str(e.account),
            person: str(e.person),
            date: day(e.date, today),
            note: str(e.note),
          },
        ];
      });
    }
    case "propose_edit": {
      const id = str(args.id);
      if (!id) return [];
      const amount = num(args.amount);
      return [
        {
          type: "edit",
          id,
          was: str(args.was),
          amount: amount && amount > 0 ? amount : undefined,
          title: str(args.title),
          category: str(args.category),
          account: str(args.account),
          date: str(args.date) && /^\d{4}-\d{2}-\d{2}$/.test(str(args.date)!) ? str(args.date) : undefined,
          note: str(args.note),
        },
      ];
    }
    case "propose_delete": {
      const items = Array.isArray(args.items) ? (args.items as Record<string, unknown>[]) : [];
      return items.flatMap((i): Proposal[] => {
        const id = str(i.id);
        return id ? [{ type: "delete", id, was: str(i.was) }] : [];
      });
    }
    case "propose_investment": {
      const amount = num(args.amount);
      const name = str(args.name);
      if (!amount || amount <= 0 || !name) return [];
      const maturity = str(args.maturityDate);
      return [
        {
          type: "investment",
          name,
          investmentType: TYPES.find((t) => t === args.investmentType) ?? "bond",
          amount,
          rate: num(args.rate),
          buyDate: day(args.buyDate, today),
          maturityDate: maturity && /^\d{4}-\d{2}-\d{2}$/.test(maturity) ? maturity : undefined,
          payout: PAYOUTS.find((p) => p === args.payout) ?? "at_maturity",
          platform: str(args.platform),
          account: str(args.account),
        },
      ];
    }
    default:
      return [];
  }
}
