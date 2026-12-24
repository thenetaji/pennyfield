const SMS_LINK = /^(?:[a-z][a-z0-9+.\-]*:)?\/{0,3}sms\/(.+)$/is;

/** Bank messages hold slashes and spaces. Encode the whole message again so a Shortcut without URL Encode still opens. */
export function smsRoute(url: string): string | null {
  const raw = SMS_LINK.exec(url)?.[1];
  if (!raw) return null;
  let message = raw;
  try {
    message = decodeURIComponent(raw);
  } catch { /* A bare % in the message: it was never encoded. */ }
  return `/sms/${encodeURIComponent(message)}`;
}
