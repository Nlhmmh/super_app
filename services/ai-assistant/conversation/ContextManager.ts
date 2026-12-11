import type {
  AiAssistantSettings,
  AiMessage,
  AiStoredMessage,
} from "@/utils/ai-assistant/types";

export type ContextBuildResult = {
  messages: AiMessage[];
  estimatedTokens: number;
  outputTokenBudget: number;
  omittedMessages: number;
};

const CONTEXT_SAFETY_MARGIN = 64;
const MIN_PROMPT_RESERVE = 256;

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

function getMinimumOutputReserve(contextLength: number): number {
  return Math.min(128, Math.max(64, Math.floor(contextLength / 8)));
}

export function buildConversationContext(
  history: readonly AiStoredMessage[],
  currentUserMessage: string,
  settings: AiAssistantSettings,
  summary?: string,
): ContextBuildResult {
  const systemMessage = settings.systemPrompt.trim();
  const corePromptTokens =
    estimateTokens(systemMessage) + estimateTokens(currentUserMessage);
  const availableForOutput =
    settings.contextLength - corePromptTokens - CONTEXT_SAFETY_MARGIN;
  const minimumOutputReserve = getMinimumOutputReserve(
    settings.contextLength,
  );
  if (availableForOutput < minimumOutputReserve) {
    throw new Error(
      "The current message and system prompt leave too little context for a useful answer. Shorten the message or increase the context length.",
    );
  }

  const promptReserve = Math.min(
    MIN_PROMPT_RESERVE,
    Math.floor(settings.contextLength / 4),
  );
  const outputTokenBudget = Math.min(
    settings.maxOutputTokens,
    settings.contextLength - promptReserve - CONTEXT_SAFETY_MARGIN,
    availableForOutput,
  );
  const available =
    settings.contextLength - outputTokenBudget - CONTEXT_SAFETY_MARGIN;
  const messages: AiMessage[] = [
    { role: "system", content: systemMessage },
  ];
  let estimatedTokens = estimateTokens(systemMessage);

  if (summary?.trim()) {
    const summaryMessage = {
      role: "system" as const,
      content: `Conversation summary: ${summary.trim()}`,
    };
    const summaryTokens = estimateTokens(summaryMessage.content);
    if (estimatedTokens + summaryTokens <= available) {
      messages.push(summaryMessage);
      estimatedTokens += summaryTokens;
    }
  }

  const recent = [...history].reverse();
  let omittedMessages = 0;
  const selected: AiMessage[] = [];
  for (let index = 0; index < recent.length; index += 1) {
    const message = recent[index];
    const next = {
      role: message.role,
      content: message.content,
    };
    const nextTokens = estimateTokens(next.content);
    if (estimatedTokens + nextTokens > available) {
      omittedMessages = recent.length - index;
      break;
    }
    selected.unshift(next);
    estimatedTokens += nextTokens;
  }
  messages.push(...selected);

  const current = { role: "user" as const, content: currentUserMessage };
  const currentTokens = estimateTokens(currentUserMessage);
  if (estimatedTokens + currentTokens > available) {
    throw new Error("The current message exceeds the available context.");
  }
  messages.push(current);
  estimatedTokens += currentTokens;

  return {
    messages,
    estimatedTokens,
    outputTokenBudget: Math.min(
      outputTokenBudget,
      settings.contextLength - estimatedTokens - CONTEXT_SAFETY_MARGIN,
    ),
    omittedMessages,
  };
}
