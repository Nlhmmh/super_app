import type { AiConversation } from "./types";

const groups = ["pinned", "today", "yesterday", "week", "older"] as const;
export type HistoryGroup = (typeof groups)[number];
export type HistorySection = { key: HistoryGroup; data: AiConversation[] };

export function nextMidnight(now: number) {
  const date = new Date(now);
  return date.setHours(24, 0, 0, 0);
}

// Use local calendar boundaries even across daylight saving changes.
export async function groupHistory(
  conversations: readonly AiConversation[],
  query: string,
  now: number,
  isCurrent: () => boolean,
): Promise<HistorySection[] | null> {
  const date = new Date(now);
  const today = date.setHours(0, 0, 0, 0);
  const yesterday = date.setDate(date.getDate() - 1);
  const week = date.setDate(date.getDate() - 6);
  const needle = query.trim().toLowerCase();
  const sections: Record<HistoryGroup, AiConversation[]> = {
    pinned: [],
    today: [],
    yesterday: [],
    week: [],
    older: [],
  };
  // The repository already orders conversations by most recent update.
  for (let start = 0; start < conversations.length; start += 250) {
    if (start) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (!isCurrent()) return null;
    for (const item of conversations.slice(start, start + 250)) {
      if (needle && !item.title.toLowerCase().includes(needle)) continue;
      const group = item.isPinned
        ? "pinned"
        : item.updatedAt >= today
          ? "today"
          : item.updatedAt >= yesterday
            ? "yesterday"
            : item.updatedAt >= week
              ? "week"
              : "older";
      sections[group].push(item);
    }
  }
  return groups
    .filter((key) => sections[key].length)
    .map((key) => ({ key, data: sections[key] }));
}
