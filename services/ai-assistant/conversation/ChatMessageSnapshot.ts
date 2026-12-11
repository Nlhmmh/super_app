import type { AiStoredMessage } from "@/utils/ai-assistant/types";

/** Keep the just-saved reply visible while the conversation query catches up. */
export function applySavedAssistantMessage(
  messages: AiStoredMessage[],
  conversationId: string | null,
  savedMessage: AiStoredMessage | null,
): AiStoredMessage[] {
  if (!savedMessage || savedMessage.conversationId !== conversationId) return messages;
  const index = messages.findIndex((message) => message.id === savedMessage.id);
  if (index < 0 || messages[index] === savedMessage) return messages;

  const next = messages.slice();
  next[index] = savedMessage;
  return next;
}
