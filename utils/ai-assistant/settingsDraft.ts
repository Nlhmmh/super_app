import {
  AI_PARAMETER_LIMITS,
  SUPER_AI_SYSTEM_PROMPT_FULL,
  SUPER_AI_SYSTEM_PROMPT_LIGHT,
} from "../../services/ai-assistant/aiSettingsStore.ts";
import type { AiAssistantSettings } from "./types";

export type Parameter = keyof typeof AI_PARAMETER_LIMITS;
export type ParameterInputs = Partial<Record<Parameter, string>>;

export function isDecimal(key: Parameter) {
  return key === "temperature" || key === "topP" || key === "repetitionPenalty";
}

export function parseParameter(key: Parameter, text: string) {
  const normalized = text.trim().replace(",", ".");
  if (!(isDecimal(key) ? /^(?:\d+\.?\d*|\.\d+)$/ : /^\d+$/).test(normalized))
    return null;
  const value = Number(normalized);
  const [min, max] = AI_PARAMETER_LIMITS[key];
  return value >= min && value <= max ? value : null;
}

export function resolveDraft(
  draft: AiAssistantSettings,
  inputs: ParameterInputs,
) {
  const values = { ...draft };
  const invalid: Parameter[] = [];
  for (const key of Object.keys(inputs) as Parameter[]) {
    const parsed = parseParameter(key, inputs[key] ?? "");
    if (parsed === null) invalid.push(key);
    else values[key] = parsed;
  }
  return { values, invalid };
}

export function promptLabel(prompt: string) {
  if (prompt === SUPER_AI_SYSTEM_PROMPT_FULL)
    return "aiAssistant.systemPromptFull";
  if (prompt === SUPER_AI_SYSTEM_PROMPT_LIGHT)
    return "aiAssistant.systemPromptLight";
  return "aiAssistant.preferences.custom";
}

export function withoutProfileInputs(inputs: ParameterInputs) {
  const next = { ...inputs };
  delete next.threads;
  delete next.contextLength;
  delete next.maxOutputTokens;
  return next;
}
