import { smsRoute } from "@/lib/sms/link";

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return smsRoute(path) ?? path;
}
