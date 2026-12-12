import type { AiStoredMessage } from "@/utils/ai-assistant/types";

export function createAssistantReplyPersistence({
  initialContent,
  saveMessage,
  onFinalSaved,
}: {
  initialContent: string;
  saveMessage: (message: AiStoredMessage) => Promise<void>;
  onFinalSaved: (message: AiStoredMessage) => void;
}) {
  let lastContent = initialContent;
  let error: unknown = null;
  let pending = Promise.resolve();

  return {
    get lastContent() {
      return lastContent;
    },
    get error() {
      return error;
    },
    write(message: AiStoredMessage, final = false) {
      pending = pending
        .then(async () => {
          if (!final && message.content === lastContent) return;
          await saveMessage(message);
          lastContent = message.content;
          if (final) onFinalSaved(message);
        })
        .catch((reason: unknown) => {
          error ??= reason;
        });
      return pending;
    },
    flush: () => pending,
  };
}
