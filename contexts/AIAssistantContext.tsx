import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";
import { File } from "expo-file-system";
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
  DEFAULT_AI_SETTINGS,
  loadAiSettings,
  sanitizeAiSettings,
  saveAiSettings,
} from "@/services/ai-assistant/aiSettingsStore";
import { GenerationController } from "@/services/ai-assistant/inference/GenerationController";
import { LlamaInferenceEngine } from "@/services/ai-assistant/inference/LlamaInferenceEngine";
import { appendWithoutOverlap } from "@/services/ai-assistant/inference/StreamNormalizer";
import {
  createMessage,
  getConversationMessages,
  getConversations,
  removeConversation,
  removeMessage,
  saveMessage,
  saveMessageUpdate,
  startConversation,
} from "@/services/ai-assistant/conversation/ConversationService";
import { buildConversationContext } from "@/services/ai-assistant/conversation/ContextManager";
import {
  ModelManager,
  type ModelDownloadProgress,
} from "@/services/ai-assistant/models/ModelManager";
import { getCatalogEntry } from "@/services/ai-assistant/models/ModelCatalog";
import { clearConversations } from "@/services/ai-assistant/persistence/ConversationRepository";
import {
  applyModelSamplingDefaults,
  type GgufModelProfile,
} from "@/services/ai-assistant/inference/GgufModelProfile";

const ACTIVE_MODEL_KEY = "ai-assistant.active-model.v1";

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

type AIAssistantContextValue = {
  ready: boolean;
  status: AiInferenceStatus;
  settings: AiAssistantSettings;
  models: AiModelRecord[];
  activeModel: AiModelRecord | null;
  runtimeInfo: AiRuntimeInfo | null;
  conversations: AiConversation[];
  streamingState: AiStreamingState;
  reasoningByMessageId: Readonly<Record<string, AiReasoningRecord>>;
  streamingText: string;
  lastMetrics: AiGenerationMetrics | null;
  lastMetricsMessageId: string | null;
  lastGenerationError: string | null;
  modelDownloadProgress: ModelDownloadProgress | null;
  saveSettings: (settings: AiAssistantSettings) => Promise<void>;
  loadModel: (model: AiModelRecord) => Promise<void>;
  unloadModel: () => Promise<void>;
  sendMessage: (conversationId: string | null, content: string) => Promise<string>;
  regenerateMessage: (conversationId: string, messageId: string) => Promise<void>;
  continueMessage: (conversationId: string, messageId: string) => Promise<void>;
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

function estimateTokenCount(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

function getModelSettings(
  modelId: string,
  settings: AiAssistantSettings,
  profile?: GgufModelProfile | null,
): AiAssistantSettings {
  const entry = getCatalogEntry(modelId);
  const resolvedSettings = {
    ...settings,
    maxOutputTokens:
      entry && settings.maxOutputTokens === DEFAULT_AI_SETTINGS.maxOutputTokens
        ? entry.defaultMaxOutputTokens
        : !entry &&
            profile?.family === "qwen3.5" &&
            settings.maxOutputTokens === DEFAULT_AI_SETTINGS.maxOutputTokens
          ? 1024
          : settings.maxOutputTokens,
  };
  return {
    ...resolvedSettings,
    ...applyModelSamplingDefaults(resolvedSettings, profile?.family ?? "other"),
  };
}

export function AIAssistantProvider({ children }: PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<AiInferenceStatus>("idle");
  const [settings, setSettings] = useState<AiAssistantSettings>(DEFAULT_AI_SETTINGS);
  const [models, setModels] = useState<AiModelRecord[]>([]);
  const [activeModel, setActiveModel] = useState<AiModelRecord | null>(null);
  const [runtimeInfo, setRuntimeInfo] = useState<AiRuntimeInfo | null>(null);
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [streamingState, setStreamingState] = useState<AiStreamingState>(EMPTY_STREAMING_STATE);
  const [reasoningByMessageId, setReasoningByMessageId] = useState<
    Record<string, AiReasoningRecord>
  >({});
  const [lastMetrics, setLastMetrics] = useState<AiGenerationMetrics | null>(null);
  const [lastMetricsMessageId, setLastMetricsMessageId] = useState<string | null>(null);
  const [modelDownloadProgress, setModelDownloadProgress] =
    useState<ModelDownloadProgress | null>(null);
  const [lastGenerationError, setLastGenerationError] = useState<string | null>(null);

  const engine = useMemo(() => new LlamaInferenceEngine(setStatus), []);
  const generationController = useMemo(() => new GenerationController(engine), [engine]);
  const modelManager = useMemo(
    () =>
      new ModelManager({
        onProgress: (progress) => setModelDownloadProgress(progress),
        onStatusChange: (model) =>
          setModels((current) => [model, ...current.filter((item) => item.id !== model.id)]),
      }),
    [],
  );

  const activeGenerationRef = useRef<{ runId: number; conversationId: string | null } | null>(null);
  const runIdRef = useRef(0);
  const busyRef = useRef(false);
  const switchingModelRef = useRef(false);
  useEffect(() => {
    busyRef.current =
      status === "generating" ||
      generationController.isGenerating ||
      activeGenerationRef.current !== null;
  }, [status, generationController, streamingState.messageId]);

  const refreshConversations = useCallback(async () => {
    setConversations(await getConversations());
  }, []);

  const refreshModels = useCallback(async () => {
    setModels(await modelManager.list());
  }, [modelManager]);

  const resetModelDownloadProgress = useCallback(() => {
    setModelDownloadProgress(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      loadAiSettings(),
      modelManager.list(),
      getConversations(),
      AsyncStorage.getItem(ACTIVE_MODEL_KEY),
    ])
      .then(([storedSettings, storedModels, storedConversations, activeModelId]) => {
        if (cancelled) return;
        setSettings(storedSettings);
        setModels(storedModels);
        setConversations(storedConversations);
        setReady(true);
        const storedActiveModel = activeModelId
          ? storedModels.find((model) => model.id === activeModelId)
          : undefined;
        if (storedActiveModel?.localPath) {
          const file = new File(storedActiveModel.localPath);
          if (file.exists) {
            const modelSettings = getModelSettings(
              storedActiveModel.id,
              storedSettings,
            );
            void engine
              .load(storedActiveModel.localPath, {
                contextLength: modelSettings.contextLength,
                threads: modelSettings.threads,
                useGpu: false,
              })
              .then((runtime) => {
                if (cancelled) return;
                setActiveModel(storedActiveModel);
                setRuntimeInfo(runtime);
              })
              .catch((error: unknown) => {
                console.error("Could not restore active AI model:", error);
                void AsyncStorage.removeItem(ACTIVE_MODEL_KEY);
              });
          } else {
            void AsyncStorage.removeItem(ACTIVE_MODEL_KEY);
          }
        }
      })
      .catch((error: unknown) => {
        console.error("Could not initialize AI Assistant:", error);
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [engine, modelManager]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        void modelManager.pause().catch((error: unknown) => {
          console.error("Could not pause AI model download:", error);
        });
      }
      if (nextState !== "active" && settings.unloadWhenInactive && engine.status === "ready") {
        void engine.unload().then(() => {
          setActiveModel(null);
          setRuntimeInfo(null);
        });
      }
    });
    return () => subscription.remove();
  }, [engine, modelManager, settings.unloadWhenInactive]);

  useEffect(() => {
    return () => {
      void engine.unload().catch((error: unknown) => {
        console.error("Could not unload AI Assistant model:", error);
      });
    };
  }, [engine]);

  const loadModel = useCallback(
    async (
      model: AiModelRecord,
      settingsOverride = settings,
      forceReload = false,
    ) => {
      if (generationController.isGenerating) {
        throw new Error("Stop the current response before switching models.");
      }
      if (switchingModelRef.current) {
        throw new Error("Another model is already being loaded.");
      }
      if (!model.localPath) {
        throw new Error("The selected model is not installed.");
      }
      const file = new File(model.localPath);
      if (!file.exists) {
        throw new Error("The selected model file is missing.");
      }
      if (
        activeModel?.id === model.id &&
        engine.status === "ready" &&
        !forceReload
      ) {
        return;
      }
      switchingModelRef.current = true;
      try {
        const modelSettings = getModelSettings(
          model.id,
          settingsOverride,
          engine.getModelProfile(),
        );
        if (engine.status === "ready") {
          await engine.unload();
          setActiveModel(null);
          setRuntimeInfo(null);
          await AsyncStorage.removeItem(ACTIVE_MODEL_KEY);
        }
        const runtime = await engine.load(model.localPath, {
          contextLength: modelSettings.contextLength,
          threads: modelSettings.threads,
          useGpu: false,
        });
        await AsyncStorage.setItem(ACTIVE_MODEL_KEY, model.id);
        setActiveModel(model);
        setRuntimeInfo(runtime);
      } catch (error) {
        if (engine.status === "ready") {
          try {
            await engine.unload();
          } catch (unloadError) {
            throw new Error(
              `Model switching failed and the new model could not be unloaded: ${unloadError instanceof Error ? unloadError.message : String(unloadError)}`,
              { cause: error },
            );
          }
        }
        setActiveModel(null);
        setRuntimeInfo(null);
        await AsyncStorage.removeItem(ACTIVE_MODEL_KEY);
        throw error;
      } finally {
        switchingModelRef.current = false;
      }
    },
    [activeModel?.id, engine, generationController, settings],
  );

  const saveSettings = useCallback(
    async (nextSettings: AiAssistantSettings) => {
      const sanitized = sanitizeAiSettings(nextSettings);
      const previousModelSettings = activeModel
        ? getModelSettings(activeModel.id, settings, engine.getModelProfile())
        : null;
      const nextModelSettings = activeModel
        ? getModelSettings(activeModel.id, sanitized, engine.getModelProfile())
        : null;
      const requiresReload = Boolean(
        previousModelSettings &&
          nextModelSettings &&
          (previousModelSettings.contextLength !==
            nextModelSettings.contextLength ||
            previousModelSettings.threads !== nextModelSettings.threads),
      );
      if (requiresReload && generationController.isGenerating) {
        throw new Error("Stop the current response before changing context settings.");
      }
      await saveAiSettings(sanitized);
      setSettings(sanitized);
      if (requiresReload && activeModel && engine.status === "ready") {
        await loadModel(activeModel, sanitized, true);
      }
    },
    [activeModel, engine, generationController, loadModel, settings],
  );

  const unloadModel = useCallback(async () => {
    await engine.unload();
    setActiveModel(null);
    setRuntimeInfo(null);
    await AsyncStorage.removeItem(ACTIVE_MODEL_KEY);
  }, [engine]);

  const runGeneration = useCallback(
    async (args: {
      conversationId: string;
      userPrompt: string;
      history: AiStoredMessage[];
      assistantMessage: AiStoredMessage;
      summary?: string;
      continuation?: boolean;
    }): Promise<void> => {
      if (!activeModel) throw new Error("Load a model before chatting.");
      const runId = ++runIdRef.current;
      activeGenerationRef.current = { runId, conversationId: args.conversationId };
      busyRef.current = true;
      setLastMetrics(null);
      setLastMetricsMessageId(null);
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

      let lastPersisted = args.assistantMessage.content;
      let persistenceError: unknown = null;
      let persistenceQueue = Promise.resolve();
      let finalUpdateReceived = false;
      const persist = (message: AiStoredMessage, force = false) => {
        persistenceQueue = persistenceQueue
          .then(async () => {
            if (!force && message.content === lastPersisted) return;
            await saveMessageUpdate(message);
            lastPersisted = message.content;
          })
          .catch((error: unknown) => {
            persistenceError ??= error;
          });
        return persistenceQueue;
      };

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
        await generationController.generate(context.messages, {
          temperature: modelSettings.temperature,
          topP: modelSettings.topP,
          topK: modelSettings.topK,
          maxTokens: context.outputTokenBudget,
          repetitionPenalty: modelSettings.repetitionPenalty,
          threads: modelSettings.threads,
          thinkingMode: args.continuation
            ? "disabled"
            : modelSettings.thinkingMode,
          includeDiagnostics: modelSettings.showDiagnostics,
          historyTruncated: context.omittedMessages > 0,
        }, async (update) => {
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

          const visibleText = args.continuation
            ? appendWithoutOverlap(args.assistantMessage.content, update.text)
            : update.text;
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
            error:
              update.status === "incomplete"
                ? update.terminationReason ?? "unknown"
                : update.error ?? null,
            terminationReason: update.terminationReason ?? null,
          };

          if (update.status === "generating") {
            if (visibleText.length - lastPersisted.length >= 48) {
              await persist(nextMessage);
            }
          } else {
            if (update.result?.metrics) {
              setLastMetrics(update.result.metrics);
              setLastMetricsMessageId(args.assistantMessage.id);
            }
            await persist(nextMessage, true);
          }
        });
        await persistenceQueue;
        if (persistenceError) throw persistenceError;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Generation failed.";
        if (!finalUpdateReceived) {
          await persist(
            {
              ...args.assistantMessage,
              status: "error",
              error: message,
              terminationReason: null,
            },
            true,
          );
        }
        await persistenceQueue;
        const persistenceMessage =
          persistenceError instanceof Error
            ? ` Could not save the partial response: ${persistenceError.message}`
            : "";
        setLastGenerationError(`${message}${persistenceMessage}`);
        throw error;
      } finally {
        await persistenceQueue;
        if (activeGenerationRef.current?.runId === runId) {
          activeGenerationRef.current = null;
          busyRef.current = false;
          setStreamingState(EMPTY_STREAMING_STATE);
        }
        await refreshConversations();
      }
    },
    [
      activeModel,
      engine,
      generationController,
      refreshConversations,
      settings,
    ],
  );

  const sendMessage = useCallback(
    async (conversationId: string | null, content: string): Promise<string> => {
      if (busyRef.current) {
        throw new Error("Wait for the current response to finish.");
      }
      if (!activeModel) throw new Error("Load a model before chatting.");
      const normalized = content.trim();
      if (!normalized) throw new Error("Enter a message.");

      const conversation = conversationId
        ? (await getConversations()).find((item) => item.id === conversationId) ?? null
        : await startConversation(normalized);
      if (!conversation) throw new Error("Conversation not found.");

      const history = await getConversationMessages(conversation.id);
      const userMessage = createMessage(conversation.id, "user", normalized, "complete", activeModel.id);
      await saveMessage(userMessage);

      const assistantMessage = createMessage(conversation.id, "assistant", "", "streaming", activeModel.id);
      await saveMessage(assistantMessage);
      await refreshConversations();

      // run in background so first-send UI can switch out of welcome state immediately
      void runGeneration({
        conversationId: conversation.id,
        userPrompt: normalized,
        history,
        assistantMessage,
        summary: conversation.summary,
      }).catch((error: unknown) => {
        console.error("AI generation failed:", error);
      });

      return conversation.id;
    },
    [activeModel, refreshConversations, runGeneration],
  );

  const regenerateMessage = useCallback(
    async (conversationId: string, messageId: string): Promise<void> => {
      if (busyRef.current) {
        throw new Error("Wait for the current response to finish.");
      }
      if (!activeModel) throw new Error("Load a model before chatting.");
      const messages = await getConversationMessages(conversationId);
      const targetIndex = messages.findIndex((message) => message.id === messageId);
      if (targetIndex < 0) throw new Error("Message not found.");
      const target = messages[targetIndex];
      if (target.role !== "assistant") throw new Error("Only assistant messages can be regenerated.");

      let userPrompt = "";
      for (let i = targetIndex - 1; i >= 0; i -= 1) {
        if (messages[i].role === "user") {
          userPrompt = messages[i].content;
          break;
        }
      }
      if (!userPrompt.trim()) throw new Error("No user prompt found for regeneration.");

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
      const conversation = (await getConversations()).find((item) => item.id === conversationId);
      void runGeneration({
        conversationId,
        userPrompt,
        history,
        assistantMessage,
        summary: conversation?.summary,
      }).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Generation failed.";
        console.error("AI regeneration failed:", error);
        setLastGenerationError(message);
      });
    },
    [activeModel, runGeneration],
  );

  const continueMessage = useCallback(
    async (conversationId: string, messageId: string): Promise<void> => {
      if (busyRef.current) {
        throw new Error("Wait for the current response to finish.");
      }
      if (!activeModel) throw new Error("Load a model before chatting.");
      busyRef.current = true;
      try {
        const messages = await getConversationMessages(conversationId);
        const targetIndex = messages.findIndex(
          (message) => message.id === messageId,
        );
        if (targetIndex < 0) throw new Error("Message not found.");
        const target = messages[targetIndex];
        if (target.role !== "assistant" || target.status !== "incomplete") {
          throw new Error("Only an incomplete assistant response can be continued.");
        }

        let userPrompt = "";
        for (let index = targetIndex - 1; index >= 0; index -= 1) {
          if (messages[index].role === "user") {
            userPrompt = messages[index].content;
            break;
          }
        }
        if (!userPrompt.trim()) throw new Error("No user prompt found to continue.");

        const assistantMessage: AiStoredMessage = {
          ...target,
          status: "streaming",
          error: null,
          terminationReason: null,
        };
        const conversation = (await getConversations()).find(
          (item) => item.id === conversationId,
        );
        void runGeneration({
          conversationId,
          userPrompt: `${userPrompt}\n\nContinue your previous response from where it stopped. Do not repeat text already provided.`,
          history: messages.slice(0, targetIndex + 1),
          assistantMessage,
          summary: conversation?.summary,
          continuation: true,
        }).catch((error: unknown) => {
          const message = error instanceof Error ? error.message : "Generation failed.";
          console.error("AI response continuation failed:", error);
          setLastGenerationError(message);
        });
      } catch (error) {
        if (activeGenerationRef.current === null) busyRef.current = false;
        throw error;
      }
    },
    [activeModel, runGeneration],
  );

  const stopGeneration = useCallback(() => generationController.stop(), [generationController]);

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
      continueMessage,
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
      continueMessage,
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

  return <AIAssistantContext.Provider value={value}>{children}</AIAssistantContext.Provider>;
}

export function useAIAssistant(): AIAssistantContextValue {
  const context = useContext(AIAssistantContext);
  if (!context) {
    throw new Error("useAIAssistant must be used within AIAssistantProvider.");
  }
  return context;
}
