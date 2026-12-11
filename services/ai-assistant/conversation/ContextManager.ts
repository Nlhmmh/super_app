import type {
  AiAssistantSettings,
  AiMessage,
  AiStoredMessage,
} from "@/utils/ai-assistant/types";

export type ContextBuildResult = {
  messages: AiMessage[];
  estimatedTokens: number;
  omittedMessages: number;
};

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function buildConversationContext(
  history: readonly AiStoredMessage[],
  currentUserMessage: string,
  settings: AiAssistantSettings,
  summary?: string,
): ContextBuildResult {
  const reserve = Math.min(
    settings.maxOutputTokens,
    Math.floor(settings.contextLength * 0.4),
  );
  const available = Math.max(128, settings.contextLength - reserve);
  const messages: AiMessage[] = [
    { role: "system", content: settings.systemPrompt.trim() },
  ];
  let estimatedTokens = estimateTokens(settings.systemPrompt);

  if (summary?.trim()) {
    const summaryMessage = {
      role: "system" as const,
      content: `Conversation summary: ${summary.trim()}`,
    };
    const summaryTokens = estimateTokens(summaryMessage.content);
    if (estimatedTokens + summaryTokens < available) {
      messages.push(summaryMessage);
      estimatedTokens += summaryTokens;
    }
  }

  const recent = [...history].reverse();
  let omittedMessages = 0;
  const selected: AiMessage[] = [];
  for (const message of recent) {
    const next = {
      role: message.role,
      content: message.content,
    };
    const nextTokens = estimateTokens(next.content);
    if (estimatedTokens + nextTokens >= available) {
      omittedMessages += 1;
      continue;
    }
    selected.unshift(next);
    estimatedTokens += nextTokens;
  }
  messages.push(...selected);

  const current = { role: "user" as const, content: currentUserMessage };
  const currentTokens = estimateTokens(currentUserMessage);
  if (estimatedTokens + currentTokens >= available) {
    throw new Error("The current message exceeds the available context.");
  }
  messages.push(current);
  estimatedTokens += currentTokens;

  return {
    messages,
    estimatedTokens,
    omittedMessages,
  };
}
