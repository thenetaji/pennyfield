import { bankSmsPrefill } from "./prefill";

const sms = "Rs 450 debited from account XX1234 at COFFEE on 12-03-2024";
const account = (id: string, name: string, currency: string) => ({ id, name, currency });

describe("bank message prefill", () => {
  it("matches an INR account and converts into minor units", () => {
    expect(bankSmsPrefill(sms, [account("rupees", "Bank 1234", "INR")])).toMatchObject({ accountId: "rupees", amount: "45000", currency: "INR", kind: "expense", date: "2024-03-12" });
  });
  it("never applies a rupee amount to a foreign account even if its number matches", () => {
    const result = bankSmsPrefill(sms, [account("dollars", "Bank 1234", "USD")]);
    expect(result.amount).toBeUndefined();
    expect(result.accountId).toBeUndefined();
    expect(result.currency).toBe("INR");
    expect(result.memo).toBe(sms);
  });
  it("prefers the default INR account when bank matching is ambiguous", () => {
    expect(bankSmsPrefill(sms, [account("one", "Bank 1234", "INR"), account("two", "Card 1234", "INR")], "two").accountId).toBe("two");
  });
  it("uses an INR account when matching is ambiguous so the amount can be reviewed", () => {
    const result = bankSmsPrefill(sms, [account("one", "Bank 1234", "INR"), account("two", "Card 1234", "INR")]);
    expect(result.accountId).toBe("one");
    expect(result.amount).toBe("45000");
  });
  it("recovers a second encoded layer without altering the bank message", () => {
    const message = "INR 1,299.50 spent at A&B + Co. on 05-Jan-24.\nRef %123";
    expect(bankSmsPrefill(encodeURIComponent(message), [account("one", "Bank", "INR")])).toMatchObject({
      amount: "129950", kind: "expense", memo: message,
    });
  });
  it("finds the account by bank name when its name has no number", () => {
    expect(bankSmsPrefill("Rs 80 debited from Kotak Bank AC X1234", [account("cash", "Cash", "INR"), account("kotak", "Kotak", "INR")]).accountId).toBe("kotak");
  });
  it("uses the name the user gave this shop", () => {
    expect(bankSmsPrefill(sms, [account("a", "Bank", "INR")], null, { coffee: "Coffee House" })).toMatchObject({ title: "Coffee House", bankName: "Coffee" });
  });
  it("preserves unreadable text as a note without an amount", () => {
    expect(bankSmsPrefill("Unknown message", [])).toEqual({ memo: "Unknown message" });
  });
});
