import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { File } from "expo-file-system";
import { useSegments } from "expo-router";
import type {
  AiAssistantSettings,
  AiConversation,
  AiInferenceStatus,
  AiModelRecord,
  AiRuntimeInfo,
} from "@/utils/ai-assistant/types";
import {
  DEFAULT_AI_SETTINGS,
  loadAiSettings,
  sanitizeAiSettings,
  saveAiSettings,
} from "@/services/ai-assistant/aiSettingsStore";
import { LlamaInferenceEngine } from "@/services/ai-assistant/inference/LlamaInferenceEngine";
import { getConversations } from "@/services/ai-assistant/conversation/ConversationService";
import {
  ModelManager,
  type ModelDownloadProgress,
} from "@/services/ai-assistant/models/ModelManager";

import type { AssistantActivity } from "@/services/ai-assistant/inference/AssistantActivity";
import { getModelSettings } from "@/services/ai-assistant/models/modelSettings";

const ACTIVE_MODEL_KEY = "ai-assistant.active-model.v1";

export function useAssistantModels(
  activity: AssistantActivity,
  setConversations: (conversations: AiConversation[]) => void,
) {
  const [section] = useSegments();
  const [hasEnteredAssistant, setHasEnteredAssistant] = useState(false);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<AiInferenceStatus>("idle");
  const [settings, setSettings] =
    useState<AiAssistantSettings>(DEFAULT_AI_SETTINGS);
  const [models, setModels] = useState<AiModelRecord[]>([]);
  const [activeModel, setActiveModel] = useState<AiModelRecord | null>(null);
  const [runtimeInfo, setRuntimeInfo] = useState<AiRuntimeInfo | null>(null);
  const [modelDownloadProgress, setModelDownloadProgress] =
    useState<ModelDownloadProgress | null>(null);
  const engine = useMemo(() => new LlamaInferenceEngine(setStatus), []);
  const modelManager = useMemo(
    () =>
      new ModelManager({
        onProgress: (progress) => setModelDownloadProgress(progress),
        onStatusChange: (model) =>
          setModels((current) => [
            model,
            ...current.filter((item) => item.id !== model.id),
          ]),
      }),
    [],
  );

  const refreshModels = useCallback(async () => {
    setModels(await modelManager.list());
  }, [modelManager]);

  const resetModelDownloadProgress = useCallback(() => {
    setModelDownloadProgress(null);
  }, []);

  useEffect(() => {
    if (section === "ai-assistant") setHasEnteredAssistant(true);
  }, [section]);

  // Keep the provider mounted so in-progress work survives route changes.
  useEffect(() => {
    if (!hasEnteredAssistant) return;
    let cancelled = false;
    void Promise.all([
      loadAiSettings(),
      modelManager.list(),
      getConversations(),
      AsyncStorage.getItem(ACTIVE_MODEL_KEY),
    ])
      .then(
        async ([
          storedSettings,
          storedModels,
          storedConversations,
          activeModelId,
        ]) => {
          if (cancelled) return;
          setSettings(storedSettings);
          setModels(storedModels);
          setConversations(storedConversations);

          const storedActiveModel = storedModels.find(
            (model) => model.id === activeModelId,
          );
          if (storedActiveModel?.localPath) {
            const release = activity.acquire("model");
            try {
              const file = new File(storedActiveModel.localPath);
              if (!file.exists) {
                await AsyncStorage.removeItem(ACTIVE_MODEL_KEY);
                return;
              }

              const modelSettings = getModelSettings(
                storedActiveModel.id,
                storedSettings,
              );
              const runtime = await engine.load(storedActiveModel.localPath, {
                contextLength: modelSettings.contextLength,
                threads: modelSettings.threads,
                useGpu: false,
              });
              if (cancelled) return;
              setActiveModel(storedActiveModel);
              setRuntimeInfo(runtime);
            } catch (error) {
              if (cancelled) return;
              console.error("Could not restore active AI model:", error);
              await AsyncStorage.removeItem(ACTIVE_MODEL_KEY);
            } finally {
              release();
              if (!cancelled) setReady(true);
            }
          } else {
            setReady(true);
          }
        },
      )
      .catch((error: unknown) => {
        console.error("Could not initialize AI Assistant:", error);
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activity, engine, hasEnteredAssistant, modelManager, setConversations]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        void modelManager.pause().catch((error: unknown) => {
          console.error("Could not pause AI model download:", error);
        });
      }
      if (
        nextState !== "active" &&
        settings.unloadWhenInactive &&
        engine.status === "ready" &&
        !activity.isBusy()
      ) {
        const release = activity.acquire("model");
        void engine
          .unload()
          .then(() => {
            setActiveModel(null);
            setRuntimeInfo(null);
          })
          .catch((error: unknown) => {
            console.error("Could not unload AI model in background:", error);
          })
          .finally(release);
      }
    });
    return () => subscription.remove();
  }, [activity, engine, modelManager, settings.unloadWhenInactive]);

  useEffect(() => {
    return () => {
      void engine.unload().catch((error: unknown) => {
        console.error("Could not unload AI Assistant model:", error);
      });
    };
  }, [engine]);

  const replaceModel = useCallback(
    async (
      model: AiModelRecord,
      settingsOverride: AiAssistantSettings,
      forceReload = false,
    ) => {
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
      }
    },
    [activeModel?.id, engine],
  );

  const loadModel = useCallback(
    async (model: AiModelRecord) => {
      const release = activity.acquire("model");
      try {
        await replaceModel(model, settings);
      } finally {
        release();
      }
    },
    [activity, replaceModel, settings],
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
      if (requiresReload && activity.isBusy()) {
        throw new Error(
          "Stop the current response before changing context settings.",
        );
      }
      const release = requiresReload ? activity.acquire("model") : undefined;
      try {
        await saveAiSettings(sanitized);
        setSettings(sanitized);
        if (requiresReload && activeModel && engine.status === "ready") {
          await replaceModel(activeModel, sanitized, true);
        }
      } finally {
        release?.();
      }
    },
    [activeModel, activity, engine, replaceModel, settings],
  );

  const unloadModel = useCallback(async () => {
    const release = activity.acquire("model");
    try {
      await engine.unload();
      setActiveModel(null);
      setRuntimeInfo(null);
      await AsyncStorage.removeItem(ACTIVE_MODEL_KEY);
    } finally {
      release();
    }
  }, [activity, engine]);

  return {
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
  };
}
