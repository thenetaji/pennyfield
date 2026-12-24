import { extractExpoPathFromURL } from "expo-router/build/fork/extractPathFromURL";
import { getStateFromPath } from "expo-router/build/fork/getStateFromPath";
import { smsRoute } from "./link";
import { bankSmsPrefill } from "./prefill";

const config = {
  screens: { __root: { path: "", screens: { "sms/[message]": "sms/:message" } } },
};

it("keeps a Shortcut message through the deep link and prefill", () => {
  const message = "INR 1,299.50 spent at A&B + Co. on 05-Jan-24.\nRef %123";
  const url = `cadence://sms/${encodeURIComponent(message)}`;
  const path = extractExpoPathFromURL([], url);
  const state = getStateFromPath(path, config as never) as {
    routes: { state: { routes: { params: { message: string } }[] } }[];
  };
  const sms = state.routes[0]?.state.routes[0]?.params.message;
  expect(sms).toBe(message);
  expect(bankSmsPrefill(sms, [{ id: "bank", name: "Bank", currency: "INR" }]))
    .toMatchObject({ amount: "129950", kind: "expense", memo: message });
});

describe("messages from a Shortcut", () => {
  const message = "Sent Rs.500.00 from Kotak Bank AC X1234 to someone@ybl on 22-12-26.UPI Ref 672200000000. Not you, https://kotak.com/KBANKT/Fraud";
  const open = (tail: string) => {
    const path = extractExpoPathFromURL([], smsRoute(`cadence://sms/${tail}`)!);
    const state = getStateFromPath(path, config as never) as {
      routes: { state: { routes: { params: { message: string } }[] } }[];
    };
    return bankSmsPrefill(state.routes[0]!.state.routes[0]!.params.message, [
      { id: "cash", name: "Cash", currency: "INR" },
      { id: "kotak", name: "Kotak", currency: "INR" },
    ]);
  };
  it.each([
    ["encoded once", encodeURIComponent(message)],
    ["encoded twice", encodeURIComponent(encodeURIComponent(message))],
    ["not encoded", message],
    ["only spaces encoded", message.replace(/ /g, "%20")],
  ])("fills the form when the text is %s", (_how, tail) => {
    expect(open(tail)).toMatchObject({ amount: "50000", kind: "expense", accountId: "kotak", title: "someone", date: "2026-12-22", memo: message });
  });
  it("keeps a bare % sign", () => {
    expect(open("Rs 50 debited, 5% cashback / offer")).toMatchObject({ amount: "5000" });
  });
  it("leaves every other link alone", () => {
    for (const url of ["cadence://transaction/new", "cadence://", "/activity", "file:///a/sms.xlsx"]) expect(smsRoute(url)).toBeNull();
  });
});
