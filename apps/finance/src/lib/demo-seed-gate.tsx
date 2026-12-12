import { useState, type ReactNode } from "react";
import { Platform } from "react-native";

import { useDb } from "@/db/context";
import { seedDemoData, seedDemoExtras } from "@/db/dev-seed";
import { createAccount } from "@/db/repos/accounts";
import { getSetting, ICON_BACKGROUNDS, setSetting } from "@/db/repos/settings";
import type { Db } from "@/db/types";
import { surfaceLooks } from "@studio/theme";

type SeedMode = "demo" | "empty";

function requestedSeed(): SeedMode | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const mode = new URLSearchParams(window.location.search).get("seed");
  return mode === "demo" || mode === "empty" ? mode : null;
}

function requestedHide(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("hide") === "1";
}

/** `?look=`, `?icons=` (an icon background) and `?iconStyle=` pick the look for screenshot comparisons. */
function applyRequestedLook(db: Db): void {
  const params = new URLSearchParams(window.location.search);
  const look = params.get("look");
  const surface = surfaceLooks.find((l) => l === look);
  if (surface) setSetting(db, "surface_look", surface);
  const icons = params.get("icons");
  const background = ICON_BACKGROUNDS.find((b) => b === icons);
  if (background) setSetting(db, "icon_background", background);
  const style = params.get("iconStyle");
  if (style === "lucide" || style === "phosphor-fill") setSetting(db, "icon_style", style);
}

function seedEmpty(db: Db): void {
  const account = createAccount(db, {
    name: "Cash",
    type: "cash",
    currency: "USD",
    openingBalance: 0,
    color: "blue",
    isDefault: true,
  });
  setSetting(db, "display_currency", "USD");
  setSetting(db, "default_account_id", account.id);
  setSetting(db, "onboarding_done", true);
}

/** Web only: `?hide=1` also turns on Hide amounts; `?seed=demo` (populated) or `?seed=empty` (onboarded, no transactions) prepares a fresh database before the app renders. */
export function DemoSeedGate({ children }: { children: ReactNode }) {
  const db = useDb();
  useState(() => {
    const mode = requestedSeed();
    if (mode && !getSetting(db, "onboarding_done")) {
      if (mode === "demo") {
        seedDemoData(db);
        seedDemoExtras(db);
      } else seedEmpty(db);
      if (requestedHide()) setSetting(db, "hide_amounts", true);
      applyRequestedLook(db);
    }
    return true;
  });
  return <>{children}</>;
}
