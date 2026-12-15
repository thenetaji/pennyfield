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
  it("does not choose an arbitrary account when more than one matches", () => {
    const result = bankSmsPrefill(sms, [account("one", "Bank 1234", "INR"), account("two", "Card 1234", "INR")]);
    expect(result.accountId).toBeUndefined();
    expect(result.amount).toBeUndefined();
  });
  it("preserves unreadable text as a note without an amount", () => {
    expect(bankSmsPrefill("Unknown message", [])).toEqual({ memo: "Unknown message" });
  });
});
