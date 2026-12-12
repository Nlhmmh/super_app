import type { AiStoredMessage } from "./types";

// An optimistic reply has a temporary ID until the first database refresh.
export function streamingRowId(
  messages: readonly AiStoredMessage[],
  id: string | null,
) {
  if (!id) return null;
  if (messages.some((message) => message.id === id)) return id;
  const last = messages.at(-1);
  return last?.role === "assistant" && last.status === "streaming"
    ? last.id
    : null;
}

export function nearChatBottom(
  contentHeight: number,
  offset: number,
  viewportHeight: number,
) {
  return contentHeight - (offset + viewportHeight) < 120;
}
