import type { AiThinkingMode } from "@/utils/ai-assistant/types";

const QWEN35_THINKING_BUDGET = 192;
const QWEN35_THINKING_TRANSITION_TOKENS = 32;

export function getThinkingTokenAllowance(
  profile: GgufModelProfile,
  thinkingMode: AiThinkingMode,
): number {
  return profile.family === "qwen3.5" &&
    profile.supportsJinjaTemplate &&
    thinkingMode === "enabled"
    ? QWEN35_THINKING_BUDGET + QWEN35_THINKING_TRANSITION_TOKENS
    : 0;
}

export type GgufModelFamily = "qwen3.5" | "qwen3" | "other";

export type GgufModelProfile = {
  family: GgufModelFamily;
  architecture: string | null;
  name: string | null;
  chatTemplate: string | null;
  supportsJinjaTemplate: boolean;
  usesEmbeddedChatTemplate: boolean;
};

export type ModelSamplingParameters = {
  temperature: number;
  topP: number;
  topK: number;
  repetitionPenalty: number;
};

export type LlamaChatControls = {
  jinja: boolean;
  enable_thinking?: boolean;
  thinking_budget_tokens?: number;
  thinking_budget_message?: string;
  dry_multiplier?: number;
  dry_base?: number;
  dry_allowed_length?: number;
  dry_penalty_last_n?: number;
};

function getMetadataString(
  metadata: Record<string, unknown>,
  key: string,
): string | null {
  const value = metadata[key];
  return typeof value === "string" && value.trim() ? value : null;
}

export function detectGgufModelProfile(
  value: unknown,
  supportsJinjaTemplate: boolean,
): GgufModelProfile {
  const metadata =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  const architecture = getMetadataString(metadata, "general.architecture");
  const name = getMetadataString(metadata, "general.name");
  const familyHints = [
    architecture,
    name,
    getMetadataString(metadata, "general.basename"),
    getMetadataString(metadata, "general.finetune"),
  ]
    .filter((hint): hint is string => Boolean(hint))
    .join(" ")
    .toLowerCase()
    .replace(/([a-z])([0-9])/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, " ");
  const family: GgufModelFamily = /\bqwen\s+3\s+5\b/u.test(familyHints)
    ? "qwen3.5"
    : /\bqwen\s+3\b/u.test(familyHints)
      ? "qwen3"
      : "other";
  const chatTemplate = getMetadataString(metadata, "tokenizer.chat_template");

  return {
    family,
    architecture,
    name,
    chatTemplate,
    supportsJinjaTemplate,
    usesEmbeddedChatTemplate: Boolean(chatTemplate && supportsJinjaTemplate),
  };
}

export function applyModelSamplingDefaults(
  parameters: ModelSamplingParameters,
  family: GgufModelFamily,
): ModelSamplingParameters {
  if (family !== "qwen3.5") return parameters;

  return {
    temperature:
      parameters.temperature === 0.7 ? 0.6 : parameters.temperature,
    topP: parameters.topP === 0.9 ? 0.85 : parameters.topP,
    topK: parameters.topK === 40 ? 20 : parameters.topK,
    repetitionPenalty:
      parameters.repetitionPenalty === 1.1
        ? 1.15
        : parameters.repetitionPenalty,
  };
}

export function getLlamaChatControls(
  profile: GgufModelProfile,
  thinkingMode: AiThinkingMode,
  generationTokens: number,
  answerTokens: number,
): LlamaChatControls {
  const qwen35 = profile.family === "qwen3.5";
  const thinkingEnabled =
    thinkingMode === "enabled" || (thinkingMode === "auto" && !qwen35);
  const controls: LlamaChatControls = {
    jinja: profile.supportsJinjaTemplate,
  };

  if (qwen35 || thinkingMode !== "auto") {
    controls.enable_thinking = thinkingEnabled;
  }

  if (qwen35) {
    controls.dry_multiplier = 0.8;
    controls.dry_base = 1.75;
    controls.dry_allowed_length = 2;
    controls.dry_penalty_last_n = 128;
  }

  if (qwen35 && thinkingEnabled && profile.supportsJinjaTemplate) {
    controls.thinking_budget_tokens = Math.min(
      QWEN35_THINKING_BUDGET,
      Math.max(0, generationTokens - answerTokens - QWEN35_THINKING_TRANSITION_TOKENS),
    );
    controls.thinking_budget_message =
      "Conclude your reasoning and answer the user now.";
  }

  return controls;
}
