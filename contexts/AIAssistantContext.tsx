import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import type {
  AiAssistantSettings,
  AiConversation,
  AiGenerationMetrics,
  AiInferenceStatus,
  AiMessage,
  AiModelRecord,
  AiReasoningRecord,
  AiRuntimeInfo,
  AiStoredMessage,
  AiStreamingState,
} from "@/utils/ai-assistant/types";
import { GenerationController } from "@/services/ai-assistant/inference/GenerationController";
import { stopAndWaitForReply } from "@/services/ai-assistant/inference/stopAndWaitForReply";
import {
  getConversations,
  removeConversation,
  removeMessage,
} from "@/services/ai-assistant/conversation/ConversationService";
import {
  ModelManager,
  type ModelDownloadProgress,
} from "@/services/ai-assistant/models/ModelManager";
import { clearConversations } from "@/services/ai-assistant/persistence/ConversationRepository";

import { useAssistantGeneration } from "@/hooks/ai-assistant/useAssistantGeneration";
import { useAssistantModels } from "@/hooks/ai-assistant/useAssistantModels";
import { createAssistantActivity } from "@/services/ai-assistant/inference/AssistantActivity";

type AIAssistantContextValue = {
  ready: boolean;
  status: AiInferenceStatus;
  settings: AiAssistantSettings;
  models: AiModelRecord[];
  activeModel: AiModelRecord | null;
  runtimeInfo: AiRuntimeInfo | null;
  conversations: AiConversation[];
  streamingState: AiStreamingState;
  lastSavedAssistantMessage: AiStoredMessage | null;
  reasoningByMessageId: Readonly<Record<string, AiReasoningRecord>>;
  streamingText: string;
  lastMetrics: AiGenerationMetrics | null;
  lastMetricsMessageId: string | null;
  lastGenerationError: string | null;
  modelDownloadProgress: ModelDownloadProgress | null;
  saveSettings: (settings: AiAssistantSettings) => Promise<void>;
  loadModel: (model: AiModelRecord) => Promise<void>;
  unloadModel: () => Promise<void>;
  sendMessage: (
    conversationId: string | null,
    content: string,
  ) => Promise<string>;
  regenerateMessage: (
    conversationId: string,
    messageId: string,
  ) => Promise<void>;
  stopGeneration: () => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  deleteMessage: (id: string) => Promise<void>;
  refreshConversations: () => Promise<void>;
  refreshModels: () => Promise<void>;
  resetModelDownloadProgress: () => void;
  modelManager: ModelManager;
  /**
   * One bounded, thinking-disabled generation on the already-loaded model,
   * serialized through the same AssistantActivity lock as chat. Used by the
   * Music AI Smart Tagger; throws while a chat response is in progress.
   */
  generateTaggingText: (
    messages: readonly AiMessage[],
  ) => Promise<{ text: string; status: "complete" | "incomplete" | "cancelled" }>;
  stopTaggingGeneration: () => Promise<void>;
};

const AIAssistantContext = createContext<AIAssistantContextValue | null>(null);

export function AIAssistantProvider({ children }: PropsWithChildren) {
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activity] = useState(createAssistantActivity);
  const {
    ready,
    status,
    settings,
    models,
    activeModel,
    runtimeInfo,
    modelDownloadProgress,
    refreshModels,
    resetModelDownloadProgress,
    saveSettings,
    loadModel,
    unloadModel,
    modelManager,
    engine,
  } = useAssistantModels(activity, setConversations);
  const refreshConversations = useCallback(async () => {
    setConversations(await getConversations());
  }, []);
  const {
    streamingState,
    lastSavedAssistantMessage,
    reasoningByMessageId,
    lastMetrics,
    lastMetricsMessageId,
    lastGenerationError,
    sendMessage,
    regenerateMessage,
    stopGeneration,
  } = useAssistantGeneration({
    activity,
    engine,
    activeModel,
    settings,
    refreshConversations,
  });

  const deleteConversation = useCallback(
    async (id: string) => {
      await removeConversation(id);
      await refreshConversations();
    },
    [refreshConversations],
  );

  const clearHistory = useCallback(async () => {
    await clearConversations();
    await refreshConversations();
  }, [refreshConversations]);

  const deleteMessage = useCallback(async (id: string) => {
    await removeMessage(id);
  }, []);

  const taggingController = useMemo(
    () => new GenerationController(engine),
    [engine],
  );
  const taggingRunRef = useRef<Promise<void> | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const generateTaggingText = useCallback(
    async (
      messages: readonly AiMessage[],
    ): Promise<{ text: string; status: "complete" | "incomplete" | "cancelled" }> => {
      const release = activity.acquire("generation");
      let finalText = "";
      let finalStatus: "complete" | "incomplete" | "cancelled" = "incomplete";
      const run = taggingController
        .generate(
          messages,
          {
            temperature: 0.1,
            topP: 0.9,
            topK: 40,
            maxTokens: 384,
            repetitionPenalty: 1.05,
            threads: settingsRef.current.threads,
            thinkingMode: "disabled",
            includeDiagnostics: false,
          },
          (update) => {
            finalText = update.text;
            if (update.status === "complete") finalStatus = "complete";
            else if (update.status === "cancelled") finalStatus = "cancelled";
            else if (update.status !== "generating") finalStatus = "incomplete";
          },
        )
        .finally(() => {
          taggingRunRef.current = null;
          release();
        });
      taggingRunRef.current = run.then(() => undefined);
      await run;
      return { text: finalText, status: finalStatus };
    },
    [activity, taggingController],
  );

  const stopTaggingGeneration = useCallback(
    () =>
      stopAndWaitForReply(
        () => taggingController.stop(),
        taggingRunRef.current,
      ),
    [taggingController],
  );

  const value = useMemo(
    () => ({
      ready,
      status,
      settings,
      models,
      activeModel,
      runtimeInfo,
      conversations,
      streamingState,
      lastSavedAssistantMessage,
      reasoningByMessageId,
      streamingText: streamingState.text,
      lastMetrics,
      lastMetricsMessageId,
      lastGenerationError,
      modelDownloadProgress,
      saveSettings,
      loadModel,
      unloadModel,
      sendMessage,
      regenerateMessage,
      stopGeneration,
      deleteConversation,
      clearHistory,
      deleteMessage,
      refreshConversations,
      refreshModels,
      resetModelDownloadProgress,
      modelManager,
      generateTaggingText,
      stopTaggingGeneration,
    }),
    [
      generateTaggingText,
      stopTaggingGeneration,
      ready,
      status,
      settings,
      models,
      activeModel,
      runtimeInfo,
      conversations,
      streamingState,
      lastSavedAssistantMessage,
      reasoningByMessageId,
      lastMetrics,
      lastMetricsMessageId,
      lastGenerationError,
      modelDownloadProgress,
      saveSettings,
      loadModel,
      unloadModel,
      sendMessage,
      regenerateMessage,
      stopGeneration,
      deleteConversation,
      clearHistory,
      deleteMessage,
      refreshConversations,
      refreshModels,
      resetModelDownloadProgress,
      modelManager,
    ],
  );

  return (
    <AIAssistantContext.Provider value={value}>
      {children}
    </AIAssistantContext.Provider>
  );
}

export function useAIAssistant(): AIAssistantContextValue {
  const context = useContext(AIAssistantContext);
  if (!context) {
    throw new Error("useAIAssistant must be used within AIAssistantProvider.");
  }
  return context;
}
