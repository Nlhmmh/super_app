import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { applySavedAssistantMessage } from "@/services/ai-assistant/conversation/ChatMessageSnapshot";
import { getConversationMessages } from "@/services/ai-assistant/conversation/ConversationService";
import type {
  AiStoredMessage,
  AiStreamingState,
} from "@/utils/ai-assistant/types";

export function useChatMessages(
  currentConversationId: string | null,
  lastSavedAssistantMessage: AiStoredMessage | null,
  streamingState: AiStreamingState,
  generating: boolean,
) {
  const [messages, setMessages] = useState<AiStoredMessage[]>([]);
  const messageReadRef = useRef(0);

  const refreshMessages = useCallback(
    async (targetId?: string | null) => {
      const id = targetId ?? currentConversationId;
      const requestId = ++messageReadRef.current;
      if (!id) return;
      const next = await getConversationMessages(id);
      if (messageReadRef.current === requestId) setMessages(next);
    },
    [currentConversationId],
  );

  useEffect(() => {
    void refreshMessages();
    return () => {
      messageReadRef.current += 1;
    };
  }, [refreshMessages]);

  const savedMessageForThisChat =
    lastSavedAssistantMessage?.conversationId === currentConversationId
      ? lastSavedAssistantMessage
      : null;

  useEffect(() => {
    // The native engine becomes ready before SQLite finishes saving the reply.
    if (savedMessageForThisChat) void refreshMessages();
  }, [savedMessageForThisChat, refreshMessages]);

  const streamingForThisChat =
    generating &&
    streamingState.conversationId === currentConversationId &&
    !!streamingState.messageId;

  const displayMessages = useMemo(() => {
    const savedMessages = applySavedAssistantMessage(
      messages,
      currentConversationId,
      savedMessageForThisChat,
    );
    if (!streamingForThisChat) return savedMessages;

    if (
      savedMessages.some((message) => message.id === streamingState.messageId)
    ) {
      return savedMessages.map((message) =>
        message.id === streamingState.messageId
          ? {
              ...message,
              content: streamingState.text,
              status: "streaming" as const,
            }
          : message,
      );
    }
    // First-send case: local optimistic assistant row exists before real IDs are known.
    const last = savedMessages.at(-1);
    if (last?.role === "assistant" && last.status === "streaming") {
      return [
        ...savedMessages.slice(0, -1),
        { ...last, content: streamingState.text },
      ];
    }
    return savedMessages;
  }, [
    messages,
    currentConversationId,
    savedMessageForThisChat,
    streamingForThisChat,
    streamingState.messageId,
    streamingState.text,
  ]);

  return {
    setMessages,
    refreshMessages,
    displayMessages,
    streamingForThisChat,
  };
}
