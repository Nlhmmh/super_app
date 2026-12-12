import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import type {
  AiAssistantSettings,
  AiConversation,
  AiGenerationMetrics,
  AiInferenceStatus,
  AiModelRecord,
  AiReasoningRecord,
  AiRuntimeInfo,
  AiStoredMessage,
  AiStreamingState,
} from "@/utils/ai-assistant/types";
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
    }),
    [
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
