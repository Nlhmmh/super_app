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

  // Keep completed rows stable. The list delivers live text only to the streaming row.
  const displayMessages = useMemo(
    () =>
      applySavedAssistantMessage(
        messages,
        currentConversationId,
        savedMessageForThisChat,
      ),
    [messages, currentConversationId, savedMessageForThisChat],
  );

  return {
    setMessages,
    refreshMessages,
    displayMessages,
    streamingForThisChat,
  };
}
