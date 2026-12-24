import { parseBankSms } from "./parse";

describe("parseBankSms", () => {
  it("reads an HDFC UPI debit", () => {
    expect(
      parseBankSms(
        "Sent Rs.450.00 From HDFC Bank A/C *1234 To ZOMATO On 12/03/24 Ref 406212345678. Not You? Call 18002586161",
      ),
    ).toEqual({
      amount: 450,
      kind: "expense",
      merchant: "Zomato",
      last4: "1234",
      bank: "HDFC",
      date: "2024-03-12",
    });
  });

  it("reads an ICICI card spend", () => {
    expect(
      parseBankSms(
        "INR 1,299.50 spent on ICICI Bank Card XX4321 on 05-Jan-24 at AMAZON PAY. Avl Limit: INR 48,000.00.",
      ),
    ).toEqual({
      amount: 1299.5,
      kind: "expense",
      merchant: "Amazon Pay",
      last4: "4321",
      bank: "ICICI",
      date: "2024-01-05",
    });
  });

  it("reads an SBI credit", () => {
    const parsed = parseBankSms(
      "Dear Customer, your a/c no. XXXXXX5678 is credited by Rs 25,000.00 on 01-02-2024 by transfer from RAHUL SHARMA. -SBI",
    );
    expect(parsed).toMatchObject({
      amount: 25000,
      kind: "income",
      last4: "5678",
      bank: "SBI",
      date: "2024-02-01",
    });
  });

  it("reads the merchant from an Axis Info line", () => {
    const parsed = parseBankSms(
      "INR 320.00 debited from A/c no. XX9876 on 14-03-2024 Info: UPI/406123456789/Swiggy/ Axis Bank",
    );
    expect(parsed).toMatchObject({
      amount: 320,
      kind: "expense",
      merchant: "Swiggy",
      last4: "9876",
      bank: "Axis",
      date: "2024-03-14",
    });
  });

  it("uses the name before @ in a Kotak VPA", () => {
    const parsed = parseBankSms(
      "Sent Rs.75.00 from Kotak Bank AC X4455 to VPA chaiwala@okaxis on 20-03-24. UPI Ref 407012345678.",
    );
    expect(parsed).toMatchObject({
      amount: 75,
      kind: "expense",
      merchant: "chaiwala",
      last4: "4455",
      bank: "Kotak",
    });
  });

  it("treats a refund as income", () => {
    const parsed = parseBankSms(
      "Refund of Rs 999.00 credited to your account ending 2468 on 02 Apr 2024.",
    );
    expect(parsed).toMatchObject({
      amount: 999,
      kind: "income",
      last4: "2468",
      date: "2024-04-02",
    });
  });

  it("lets the word closest before the amount decide", () => {
    expect(
      parseBankSms("Refund pending. Debited Rs 100 from A/c XX1111")?.kind,
    ).toBe("expense");
  });

  it("returns null for an OTP message", () => {
    expect(
      parseBankSms("123456 is your OTP for login. Do not share it with anyone."),
    ).toBeNull();
  });

  it("returns null for a promo with Rs but no direction", () => {
    expect(
      parseBankSms("Get a pre-approved loan up to Rs 5,00,000 today. Apply now!"),
    ).toBeNull();
  });

  it("leaves unknown details empty", () => {
    expect(parseBankSms("Rs 60 debited")).toEqual({
      amount: 60,
      kind: "expense",
      merchant: null,
      last4: null,
      bank: null,
      date: null,
    });
  });
});

describe("bank alert validation", () => {
  it("does not offer an OTP purchase authorization as a transaction", () => {
    expect(parseBankSms("OTP 123456 for purchase of Rs 999 at SHOP")).toBeNull();
  });
  it("does not create an invalid calendar date", () => {
    expect(parseBankSms("Rs 50 debited on 31-02-2024")?.date).toBeNull();
  });
  it("rejects unsafe monetary amounts", () => {
    expect(parseBankSms("Rs 99999999999999999999 debited")).toBeNull();
  });
});

describe("more Indian banks", () => {
  it.each([
    ["Received Rs.250.00 in your Kotak Bank AC X1234 from someone@ybl on 22-12-26.UPI Ref:851400000000.", 250, "income", "someone", "Kotak"],
    ["Rs.1234.50 spent via Kotak Debit Card XX1234 at PAYPAL *EXAMPLE on 21/12/2026. Avl bal Rs.5000.00", 1234.5, "expense", "Paypal Example", "Kotak"],
    ["A/c *1234 debited Rs. 29.00 on 23-12-26 to Airtel. UPI:672200000000. Not you? SMS BLOCK to 18000000000 - Indian Bank", 29, "expense", "Airtel", "Indian Bank"],
    ["Rs.7000.00 credited to a/c *1234 on 18/12/2026 by a/c linked to VPA someone@ybl (UPI Ref no 672200000000) - Indian Bank", 7000, "income", "someone", "Indian Bank"],
    ["A/C X1234 Debit Rs.80.00 for UPI to ravi store on 24-08-26 Ref 672200000000. If not you? SMS FREEZE to 18000000000-IPPB", 80, "expense", "ravi store", "IPPB"],
    ["You have received a payment of Rs. 900.00 in a/c X1234 on 29/08/2026 20:10 from ASHA RAO thru IPPB. Info: UPI/CREDIT/672200000000.-IPPB", 900, "income", "Asha Rao", "IPPB"],
    ["Rs.55 debited from your Airtel Payments Bank a/c 1234 via UPI to teashop@ybl. Txn ID 672200000000", 55, "expense", "teashop", "Airtel"],
  ])("reads %s", (text, amount, kind, merchant, bank) => {
    expect(parseBankSms(text)).toMatchObject({ amount, kind, merchant, bank, last4: "1234" });
  });
});
