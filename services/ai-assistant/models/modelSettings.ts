import type { AiAssistantSettings } from "@/utils/ai-assistant/types";
import { DEFAULT_AI_SETTINGS } from "@/services/ai-assistant/aiSettingsStore";
import { getCatalogEntry } from "@/services/ai-assistant/models/ModelCatalog";
import {
  applyModelSamplingDefaults,
  type GgufModelProfile,
} from "@/services/ai-assistant/inference/GgufModelProfile";

export function getModelSettings(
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
