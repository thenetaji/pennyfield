import { extractExpoPathFromURL } from "expo-router/build/fork/extractPathFromURL";
import { getStateFromPath } from "expo-router/build/fork/getStateFromPath";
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
