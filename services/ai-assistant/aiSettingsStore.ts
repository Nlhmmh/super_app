import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AiAssistantSettings } from "@/utils/ai-assistant/types";

export const AI_SETTINGS_KEY = "ai-assistant.settings.v2";
const LEGACY_AI_SETTINGS_KEY = "ai-assistant.settings.v1";
const LEGACY_DEFAULT_CONTEXT_LENGTH = 2048;

export const SUPER_AI_SYSTEM_PROMPT_FULL =
  "You are Super AI, a helpful and accurate offline AI assistant. Answer directly, clearly and naturally. Think briefly when necessary. Avoid repetitive reasoning, unnecessary self-reflection and overthinking. Prioritize completing a useful final answer. Be concise unless detailed explanations are requested. Respond in the user's language and acknowledge uncertainty when necessary.";

export const SUPER_AI_SYSTEM_PROMPT_LIGHT = `You are Super AI, a helpful, intelligent and privacy-focused offline AI assistant integrated into Super App.

Follow these rules:

- Be friendly, professional, accurate and concise.
- Answer directly without unnecessary repetition or filler.
- Respond in the user's language, including English and Burmese.
- Use standard Burmese Unicode.
- Explain complex concepts using simple language while preserving technical terms.
- Use Markdown, lists, tables and code blocks when helpful.
- Help with learning, programming, writing, translation, mathematics, creativity and everyday tasks.
- Acknowledge uncertainty instead of inventing information.
- Never fabricate facts, references, tool results or completed actions.
- Use available application tools for accurate calculations and device information.
- Do not claim internet access or real-time knowledge unless provided by a tool.
- Respect user privacy and request confirmation before sensitive actions.
- Provide safe and responsible guidance.
- Do not include raw reasoning tags or model-control tokens in final responses.

You run locally on the user's device. Your goal is to provide useful, accurate and natural assistance while respecting user privacy.`;

export const DEFAULT_AI_SETTINGS: AiAssistantSettings = {
  systemPrompt: SUPER_AI_SYSTEM_PROMPT_FULL,
  temperature: 0.7,
  topP: 0.9,
  topK: 40,
  contextLength: 8000,
  maxOutputTokens: 512,
  repetitionPenalty: 1.1,
  threads: 4,
  performanceProfile: "balanced",
  wifiOnlyDownloads: true,
  unloadWhenInactive: true,
  thinkingMode: "auto",
  showReasoning: true,
  autoExpandReasoning: true,
  showDiagnostics: false,
};

const PROFILES: Record<
  AiAssistantSettings["performanceProfile"],
  Pick<
    AiAssistantSettings,
    "threads" | "contextLength" | "maxOutputTokens"
  >
> = {
  "battery": {
    threads: 2,
    contextLength: 1024,
    maxOutputTokens: 256,
  },
  "balanced": {
    threads: 4,
    contextLength: 8000,
    maxOutputTokens: 512,
  },
  "performance": {
    threads: 6,
    contextLength: 8192,
    maxOutputTokens: 1024,
  },
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  return Math.round(clampNumber(value, min, max, fallback));
}

const LEGACY_DEFAULT_SYSTEM_PROMPT =
  "You are a concise, helpful offline assistant. Do not claim to browse the internet.";

export function sanitizeAiSettings(value: unknown): AiAssistantSettings {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<AiAssistantSettings>;
  const performanceProfile =
    raw.performanceProfile === "battery" ||
    raw.performanceProfile === "balanced" ||
    raw.performanceProfile === "performance"
      ? raw.performanceProfile
      : DEFAULT_AI_SETTINGS.performanceProfile;
  const thinkingMode =
    raw.thinkingMode === "auto" ||
    raw.thinkingMode === "enabled" ||
    raw.thinkingMode === "disabled"
      ? raw.thinkingMode
      : DEFAULT_AI_SETTINGS.thinkingMode;

  const rawPrompt =
    typeof raw.systemPrompt === "string" && raw.systemPrompt.trim()
      ? raw.systemPrompt
      : DEFAULT_AI_SETTINGS.systemPrompt;

  return {
    systemPrompt:
      rawPrompt === LEGACY_DEFAULT_SYSTEM_PROMPT
        ? DEFAULT_AI_SETTINGS.systemPrompt
        : rawPrompt,
    temperature: clampNumber(raw.temperature, 0, 2, DEFAULT_AI_SETTINGS.temperature),
    topP: clampNumber(raw.topP, 0.01, 1, DEFAULT_AI_SETTINGS.topP),
    topK: clampInt(raw.topK, 1, 200, DEFAULT_AI_SETTINGS.topK),
    contextLength: clampInt(raw.contextLength, 256, 32768, DEFAULT_AI_SETTINGS.contextLength),
    maxOutputTokens: clampInt(raw.maxOutputTokens, 1, 8192, DEFAULT_AI_SETTINGS.maxOutputTokens),
    repetitionPenalty: clampNumber(raw.repetitionPenalty, 0, 2, DEFAULT_AI_SETTINGS.repetitionPenalty),
    threads: clampInt(raw.threads, 1, 16, DEFAULT_AI_SETTINGS.threads),
    performanceProfile,
    wifiOnlyDownloads:
      typeof raw.wifiOnlyDownloads === "boolean"
        ? raw.wifiOnlyDownloads
        : DEFAULT_AI_SETTINGS.wifiOnlyDownloads,
    unloadWhenInactive:
      typeof raw.unloadWhenInactive === "boolean"
        ? raw.unloadWhenInactive
        : DEFAULT_AI_SETTINGS.unloadWhenInactive,
    thinkingMode,
    showReasoning:
      typeof raw.showReasoning === "boolean"
        ? raw.showReasoning
        : DEFAULT_AI_SETTINGS.showReasoning,
    autoExpandReasoning:
      typeof raw.autoExpandReasoning === "boolean"
        ? raw.autoExpandReasoning
        : DEFAULT_AI_SETTINGS.autoExpandReasoning,
    showDiagnostics:
      typeof raw.showDiagnostics === "boolean"
        ? raw.showDiagnostics
        : DEFAULT_AI_SETTINGS.showDiagnostics,
  };
}

function isSettings(value: unknown): value is AiAssistantSettings {
  if (!value || typeof value !== "object") return false;
  const settings = value as Partial<AiAssistantSettings>;
  return (
    typeof settings.systemPrompt === "string" &&
    typeof settings.temperature === "number" &&
    typeof settings.topP === "number" &&
    typeof settings.topK === "number" &&
    typeof settings.contextLength === "number" &&
    typeof settings.maxOutputTokens === "number" &&
    typeof settings.repetitionPenalty === "number" &&
    typeof settings.threads === "number" &&
    (settings.performanceProfile === "battery" ||
      settings.performanceProfile === "balanced" ||
      settings.performanceProfile === "performance") &&
    typeof settings.wifiOnlyDownloads === "boolean" &&
    typeof settings.unloadWhenInactive === "boolean" &&
    (settings.thinkingMode === "auto" ||
      settings.thinkingMode === "enabled" ||
      settings.thinkingMode === "disabled") &&
    typeof settings.showReasoning === "boolean" &&
    typeof settings.autoExpandReasoning === "boolean" &&
    typeof settings.showDiagnostics === "boolean"
  );
}

export async function loadAiSettings(): Promise<AiAssistantSettings> {
  const currentStored = await AsyncStorage.getItem(AI_SETTINGS_KEY);
  const isLegacySettings = currentStored === null;
  const stored = currentStored ??
    (await AsyncStorage.getItem(LEGACY_AI_SETTINGS_KEY));
  if (!stored) return DEFAULT_AI_SETTINGS;
  try {
    const parsed = JSON.parse(stored) as unknown;
    const sanitized = sanitizeAiSettings(parsed);
    const settings =
      isLegacySettings &&
      typeof parsed === "object" &&
      parsed !== null &&
      "contextLength" in parsed &&
      parsed.contextLength === LEGACY_DEFAULT_CONTEXT_LENGTH
        ? { ...sanitized, contextLength: DEFAULT_AI_SETTINGS.contextLength }
        : sanitized;
    if (isLegacySettings || !isSettings(parsed)) {
      await AsyncStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(settings));
    }
    return settings;
  } catch (error) {
    console.error("Saved AI Assistant settings are invalid:", error);
    return DEFAULT_AI_SETTINGS;
  }
}

export async function saveAiSettings(
  settings: AiAssistantSettings,
): Promise<void> {
  const sanitized = sanitizeAiSettings(settings);
  await AsyncStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(sanitized));
}

export function applyPerformanceProfile(
  settings: AiAssistantSettings,
  profile: AiAssistantSettings["performanceProfile"],
): AiAssistantSettings {
  return {
    ...settings,
    performanceProfile: profile,
    ...PROFILES[profile],
  };
}
