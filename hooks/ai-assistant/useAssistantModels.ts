import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  findStartupModel,
  isInstalledModel,
} from "@/services/ai-assistant/models/autoLoad";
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
  modelFileExists,
  type ModelDownloadProgress,
} from "@/services/ai-assistant/models/ModelManager";

import type { AssistantActivity } from "@/services/ai-assistant/inference/AssistantActivity";
import { getModelSettings } from "@/services/ai-assistant/models/modelSettings";

const ACTIVE_MODEL_KEY = "ai-assistant.active-model.v1";

export function useAssistantModels(
  activity: AssistantActivity,
  setConversations: (conversations: AiConversation[]) => void,
) {
  const segments: readonly string[] = useSegments();
  const [section, page] = segments;
  const inAssistant = section === "ai-assistant";
  const [foreground, setForeground] = useState(
    AppState.currentState !== "background",
  );
  const [autoLoad, setAutoLoad] = useState<"loading" | "error" | null>(null);
  const attempted = useRef(false);
  const visible = useRef(false);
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
    if (inAssistant) setHasEnteredAssistant(true);
    visible.current = inAssistant && foreground;
    if (!visible.current) {
      attempted.current = false;
      setAutoLoad((current) => (current === "error" ? null : current));
    }
    return () => {
      visible.current = false;
    };
  }, [inAssistant, foreground]);

  // Keep the provider mounted so in-progress work survives route changes.
  useEffect(() => {
    if (!hasEnteredAssistant) return;
    let cancelled = false;
    void Promise.all([
      loadAiSettings(),
      modelManager.list(),
      getConversations(),
    ])
      .then(([storedSettings, storedModels, storedConversations]) => {
        if (cancelled) return;
        setSettings(storedSettings);
        setModels(storedModels);
        setConversations(storedConversations);
        // Navigation only depends on persisted data, not native inference.
        setReady(true);
      })
      .catch((error: unknown) => {
        console.error("Could not initialize AI Assistant:", error);
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [hasEnteredAssistant, modelManager, setConversations]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      setForeground(nextState === "active");
      visible.current = inAssistant && nextState === "active";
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
  }, [
    activity,
    engine,
    inAssistant,
    modelManager,
    settings.unloadWhenInactive,
  ]);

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
      keepLoaded?: () => boolean,
    ) => {
      if (!model.localPath) {
        throw new Error("The selected model is not installed.");
      }
      // Automatic selection already checked the file asynchronously.
      if (!keepLoaded && !(await modelFileExists(model.localPath))) {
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
        if (keepLoaded && !keepLoaded()) {
          await engine.unload();
          return;
        }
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

  // Only start work for the home screen or a chat. Visiting Models must
  // still allow the user to manage files without starting inference.
  useEffect(() => {
    if (page === "models" && autoLoad === "error") {
      attempted.current = false;
      setAutoLoad(null);
      return;
    }
    if (
      !ready ||
      !foreground ||
      !inAssistant ||
      (page && page !== "chat") ||
      activeModel ||
      attempted.current ||
      autoLoad ||
      activity.isBusy() ||
      !models.some(isInstalledModel)
    )
      return;

    // Give the screen a frame to paint before probing files and starting llama.
    const frame = requestAnimationFrame(() => {
      if (!visible.current || attempted.current || activity.isBusy()) return;
      attempted.current = true;
      const release = activity.acquire("model");
      setAutoLoad("loading");
      const isCurrent = () => visible.current;
      void (async () => {
        try {
          const preferred = await AsyncStorage.getItem(ACTIVE_MODEL_KEY);
          const model = await findStartupModel(
            models,
            preferred,
            modelFileExists,
            isCurrent,
          );
          if (!isCurrent()) return;
          if (!model) throw new Error("No installed model file is available.");
          await replaceModel(model, settings, false, isCurrent);
        } catch (error) {
          if (isCurrent()) {
            console.warn("Could not automatically load an AI model:", error);
            setAutoLoad("error");
          }
        } finally {
          release();
          setAutoLoad((current) => (current === "loading" ? null : current));
        }
      })();
    });
    return () => cancelAnimationFrame(frame);
  }, [
    activity,
    activeModel,
    autoLoad,
    foreground,
    inAssistant,
    models,
    page,
    ready,
    replaceModel,
    settings,
  ]);

  const loadModel = useCallback(
    async (model: AiModelRecord) => {
      const release = activity.acquire("model");
      try {
        attempted.current = true;
        setAutoLoad(null);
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
    attempted.current = true;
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
    status: autoLoad ?? status,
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
