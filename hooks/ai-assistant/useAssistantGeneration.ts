import { stopAndWaitForReply } from "@/services/ai-assistant/inference/stopAndWaitForReply";
import { createAssistantReplyPersistence } from "@/services/ai-assistant/conversation/AssistantReplyPersistence";
import { useCallback, useMemo, useRef, useState } from "react";
import type {
  AiAssistantSettings,
  AiGenerationMetrics,
  AiModelRecord,
  AiReasoningRecord,
  AiStoredMessage,
  AiStreamingState,
} from "@/utils/ai-assistant/types";
import { GenerationController } from "@/services/ai-assistant/inference/GenerationController";
import { LlamaInferenceEngine } from "@/services/ai-assistant/inference/LlamaInferenceEngine";
import {
  createMessage,
  getConversationMessages,
  getConversations,
  saveMessage,
  saveMessageUpdate,
  startConversation,
} from "@/services/ai-assistant/conversation/ConversationService";
import { buildConversationContext } from "@/services/ai-assistant/conversation/ContextManager";

import type { AssistantActivity } from "@/services/ai-assistant/inference/AssistantActivity";
import { getModelSettings } from "@/services/ai-assistant/models/modelSettings";

const EMPTY_STREAMING_STATE: AiStreamingState = {
  conversationId: null,
  messageId: null,
  rawText: "",
  text: "",
  reasoning: "",
  isReasoningOpen: false,
  reasoningDurationMs: null,
  startedAt: null,
};

function estimateTokenCount(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function useAssistantGeneration({
  activity,
  engine,
  activeModel,
  settings,
  refreshConversations,
}: {
  activity: AssistantActivity;
  engine: LlamaInferenceEngine;
  activeModel: AiModelRecord | null;
  settings: AiAssistantSettings;
  refreshConversations: () => Promise<void>;
}) {
  const [streamingState, setStreamingState] = useState<AiStreamingState>(
    EMPTY_STREAMING_STATE,
  );
  const [lastSavedAssistantMessage, setLastSavedAssistantMessage] =
    useState<AiStoredMessage | null>(null);
  const [reasoningByMessageId, setReasoningByMessageId] = useState<
    Record<string, AiReasoningRecord>
  >({});
  const [lastMetrics, setLastMetrics] = useState<AiGenerationMetrics | null>(
    null,
  );
  const [lastMetricsMessageId, setLastMetricsMessageId] = useState<
    string | null
  >(null);
  const [lastGenerationError, setLastGenerationError] = useState<string | null>(
    null,
  );

  const generationController = useMemo(
    () => new GenerationController(engine),
    [engine],
  );
  const activeGenerationRef = useRef<{
    runId: number;
    conversationId: string | null;
  } | null>(null);
  const runIdRef = useRef(0);
  const replyCompletion = useRef<Promise<void> | null>(null);

  const trackReplyCompletion = useCallback(
    (reply: Promise<void>, release: () => void) => {
      replyCompletion.current = reply.finally(() => {
        release();
        replyCompletion.current = null;
      });
    },
    [],
  );
  const runGeneration = useCallback(
    async (args: {
      conversationId: string;
      userPrompt: string;
      history: AiStoredMessage[];
      assistantMessage: AiStoredMessage;
      summary?: string;
    }): Promise<void> => {
      if (!activeModel) throw new Error("Load a model before chatting.");
      const runId = ++runIdRef.current;
      activeGenerationRef.current = {
        runId,
        conversationId: args.conversationId,
      };
      setLastMetrics(null);
      setLastMetricsMessageId(null);
      setLastSavedAssistantMessage((message) =>
        message?.id === args.assistantMessage.id ? null : message,
      );
      setStreamingState({
        conversationId: args.conversationId,
        messageId: args.assistantMessage.id,
        rawText: "",
        text: args.assistantMessage.content,
        reasoning: "",
        isReasoningOpen: false,
        reasoningDurationMs: null,
        startedAt: Date.now(),
      });

      const modelSettings = getModelSettings(
        activeModel.id,
        settings,
        engine.getModelProfile(),
      );

      let finalUpdateReceived = false;
      const persistence = createAssistantReplyPersistence({
        initialContent: args.assistantMessage.content,
        saveMessage: saveMessageUpdate,
        onFinalSaved: setLastSavedAssistantMessage,
      });

      setLastGenerationError(null);
      let reasoningStartedAt: number | null = null;
      let reasoningDurationMs: number | null = null;
      try {
        const context = buildConversationContext(
          args.history,
          args.userPrompt,
          modelSettings,
          args.summary,
        );
        await generationController.generate(
          context.messages,
          {
            temperature: modelSettings.temperature,
            topP: modelSettings.topP,
            topK: modelSettings.topK,
            maxTokens: context.outputTokenBudget,
            repetitionPenalty: modelSettings.repetitionPenalty,
            threads: modelSettings.threads,
            thinkingMode: modelSettings.thinkingMode,
            includeDiagnostics: modelSettings.showDiagnostics,
            historyTruncated: context.omittedMessages > 0,
          },
          async (update) => {
            if (runIdRef.current !== runId) return;
            if (activeGenerationRef.current?.runId !== runId) return;
            if (update.status !== "generating") finalUpdateReceived = true;

            const now = Date.now();
            if (
              (update.isReasoningOpen || update.reasoning.length > 0) &&
              reasoningStartedAt === null
            ) {
              reasoningStartedAt = now;
            }
            if (
              reasoningStartedAt !== null &&
              reasoningDurationMs === null &&
              !update.isReasoningOpen
            ) {
              reasoningDurationMs = now - reasoningStartedAt;
            }
            if (
              update.status !== "generating" &&
              update.reasoning.trim() &&
              reasoningStartedAt === null
            ) {
              reasoningStartedAt = now;
              reasoningDurationMs = 0;
            }
            if (
              update.status !== "generating" &&
              reasoningStartedAt !== null &&
              reasoningDurationMs === null
            ) {
              reasoningDurationMs = now - reasoningStartedAt;
            }

            const visibleText = update.text;
            setStreamingState((current) => ({
              conversationId: args.conversationId,
              messageId: args.assistantMessage.id,
              rawText: update.rawText,
              text: visibleText,
              reasoning: update.reasoning,
              isReasoningOpen: Boolean(update.isReasoningOpen),
              reasoningDurationMs:
                reasoningDurationMs ?? current.reasoningDurationMs,
              startedAt: current.startedAt ?? Date.now(),
            }));
            if (update.status !== "generating" && update.reasoning.trim()) {
              setReasoningByMessageId((current) => {
                const next = {
                  ...current,
                  [args.assistantMessage.id]: {
                    content: update.reasoning,
                    durationMs: reasoningDurationMs ?? 0,
                  },
                };
                const ids = Object.keys(next);
                if (ids.length > 100) delete next[ids[0]];
                return next;
              });
            }

            const nextMessage: AiStoredMessage = {
              ...args.assistantMessage,
              content: visibleText,
              tokenCount: estimateTokenCount(visibleText),
              status:
                update.status === "incomplete"
                  ? "incomplete"
                  : update.status === "complete"
                    ? "complete"
                    : update.status === "cancelled"
                      ? "cancelled"
                      : update.status === "error"
                        ? "error"
                        : "streaming",
              error: update.error ?? null,
              terminationReason:
                update.terminationReason ??
                (update.status === "incomplete" ? "unknown" : null),
            };

            if (update.status === "generating") {
              if (visibleText.length - persistence.lastContent.length >= 48) {
                await persistence.write(nextMessage);
              }
            } else {
              if (update.result?.metrics) {
                setLastMetrics(update.result.metrics);
                setLastMetricsMessageId(args.assistantMessage.id);
              }
              await persistence.write(nextMessage, true);
            }
          },
        );
        await persistence.flush();
        if (persistence.error) throw persistence.error;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Generation failed.";
        if (!finalUpdateReceived) {
          await persistence.write(
            {
              ...args.assistantMessage,
              status: "error",
              error: message,
              terminationReason: null,
            },
            true,
          );
        }
        await persistence.flush();
        const persistenceMessage =
          persistence.error instanceof Error
            ? ` Could not save the partial response: ${persistence.error.message}`
            : "";
        setLastGenerationError(`${message}${persistenceMessage}`);
        throw error;
      } finally {
        await persistence.flush();
        if (activeGenerationRef.current?.runId === runId) {
          activeGenerationRef.current = null;
          setStreamingState(EMPTY_STREAMING_STATE);
        }
        await refreshConversations();
      }
    },
    [activeModel, engine, generationController, refreshConversations, settings],
  );

  const sendMessage = useCallback(
    async (conversationId: string | null, content: string): Promise<string> => {
      const release = activity.acquire("generation");
      let scheduled = false;
      try {
        if (!activeModel) throw new Error("Load a model before chatting.");
        const normalized = content.trim();
        if (!normalized) throw new Error("Enter a message.");

        const conversation = conversationId
          ? ((await getConversations()).find(
              (item) => item.id === conversationId,
            ) ?? null)
          : await startConversation(normalized);
        if (!conversation) throw new Error("Conversation not found.");

        const history = await getConversationMessages(conversation.id);
        const userMessage = createMessage(
          conversation.id,
          "user",
          normalized,
          "complete",
          activeModel.id,
        );
        await saveMessage(userMessage);

        const assistantMessage = createMessage(
          conversation.id,
          "assistant",
          "",
          "streaming",
          activeModel.id,
        );
        await saveMessage(assistantMessage);
        await refreshConversations();

        // run in background so first-send UI can switch out of welcome state immediately
        scheduled = true;
        trackReplyCompletion(
          runGeneration({
            conversationId: conversation.id,
            userPrompt: normalized,
            history,
            assistantMessage,
            summary: conversation.summary,
          }).catch((error: unknown) => {
            console.error("AI generation failed:", error);
          }),
          release,
        );

        return conversation.id;
      } finally {
        if (!scheduled) release();
      }
    },
    [
      activeModel,
      activity,
      refreshConversations,
      runGeneration,
      trackReplyCompletion,
    ],
  );

  const regenerateMessage = useCallback(
    async (conversationId: string, messageId: string): Promise<void> => {
      const release = activity.acquire("generation");
      let scheduled = false;
      try {
        if (!activeModel) throw new Error("Load a model before chatting.");
        const messages = await getConversationMessages(conversationId);
        const targetIndex = messages.findIndex(
          (message) => message.id === messageId,
        );
        if (targetIndex < 0) throw new Error("Message not found.");
        const target = messages[targetIndex];
        if (target.role !== "assistant")
          throw new Error("Only assistant messages can be regenerated.");

        let userPrompt = "";
        for (let i = targetIndex - 1; i >= 0; i -= 1) {
          if (messages[i].role === "user") {
            userPrompt = messages[i].content;
            break;
          }
        }
        if (!userPrompt.trim())
          throw new Error("No user prompt found for regeneration.");

        const assistantMessage: AiStoredMessage = {
          ...target,
          content: "",
          tokenCount: 0,
          status: "streaming",
          error: null,
          terminationReason: null,
        };
        await saveMessageUpdate(assistantMessage);
        const history = messages.slice(0, Math.max(0, targetIndex - 1));
        const conversation = (await getConversations()).find(
          (item) => item.id === conversationId,
        );
        scheduled = true;
        trackReplyCompletion(
          runGeneration({
            conversationId,
            userPrompt,
            history,
            assistantMessage,
            summary: conversation?.summary,
          }).catch((error: unknown) => {
            const message =
              error instanceof Error ? error.message : "Generation failed.";
            console.error("AI regeneration failed:", error);
            setLastGenerationError(message);
          }),
          release,
        );
      } finally {
        if (!scheduled) release();
      }
    },
    [activeModel, activity, runGeneration, trackReplyCompletion],
  );

  const stopGeneration = useCallback(
    () =>
      stopAndWaitForReply(
        () => generationController.stop(),
        replyCompletion.current,
      ),
    [generationController],
  );

  return {
    streamingState,
    lastSavedAssistantMessage,
    reasoningByMessageId,
    lastMetrics,
    lastMetricsMessageId,
    lastGenerationError,
    sendMessage,
    regenerateMessage,
    stopGeneration,
  };
}
