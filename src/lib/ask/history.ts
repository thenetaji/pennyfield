import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";

import type { ProposalItem } from "./actions";
import type { AskLogEntry, AskStep } from "./gemini";

export type SavedTurn = {
  question: string;
  answer: string | null;
  steps: AskStep[];
  failed?: boolean;
  log?: AskLogEntry[];
  detail?: string;
  proposals?: ProposalItem[];
  /** Names of files sent with the question; the files themselves are not kept. */
  files?: string[];
};
export type Chat = { id: string; startedAt: number; turns: SavedTurn[] };

const MAX_CHATS = 30;
// In the sandbox beside the key, outside the database, so backups and exports never carry it.
const file = () => new File(Paths.document, "ask-chats.json");

export function loadChats(): Chat[] {
  if (Platform.OS === "web") return [];
  try {
    const f = file();
    if (!f.exists) return [];
    const parsed = JSON.parse(f.textSync()) as unknown;
    return Array.isArray(parsed) ? (parsed as Chat[]) : [];
  } catch {
    return [];
  }
}

/** Newest first; empty chats are dropped and only the last 30 kept. */
export function saveChats(chats: readonly Chat[]): void {
  const keep = chats
    .filter((c) => c.turns.length > 0)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, MAX_CHATS);
  if (Platform.OS === "web") return;
  try {
    const f = file();
    if (!f.exists) f.create();
    f.write(JSON.stringify(keep));
  } catch {
    // Losing history must never take Ask down with it.
  }
}

export const newChat = (): Chat => ({
  id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  startedAt: Date.now(),
  turns: [],
});
