import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_PARAMETER_LIMITS,
  DEFAULT_AI_SETTINGS,
  SUPER_AI_SYSTEM_PROMPT_FULL,
  SUPER_AI_SYSTEM_PROMPT_LIGHT,
  applyPerformanceProfile,
  sanitizeAiSettings,
} from "../services/ai-assistant/aiSettingsStore.ts";
import {
  type Parameter,
  parseParameter,
  promptLabel,
  resolveDraft,
  withoutProfileInputs,
} from "../utils/ai-assistant/settingsDraft.ts";

test("editable numeric fields match saved limits and preserve precise decimals", () => {
  for (const key of Object.keys(AI_PARAMETER_LIMITS) as Parameter[]) {
    const [min, max] = AI_PARAMETER_LIMITS[key];
    for (const value of [min, max]) {
      assert.equal(parseParameter(key, String(value)), value);
      assert.equal(
        sanitizeAiSettings({ ...DEFAULT_AI_SETTINGS, [key]: value })[key],
        value,
      );
    }
    for (const invalid of [
      "",
      " ",
      ".",
      "NaN",
      String(max + 1),
      String(min - 1),
    ]) {
      assert.equal(parseParameter(key, invalid), null);
    }
  }
  assert.equal(parseParameter("temperature", "0."), 0);
  assert.equal(parseParameter("temperature", "0,653"), 0.653);
  assert.equal(parseParameter("topP", ".23"), 0.23);
  assert.equal(parseParameter("threads", "1.5"), null);
});

test("incomplete inputs do not overwrite the draft and a profile replaces only its three fields", () => {
  const inputs = {
    temperature: "0.62",
    threads: "",
    contextLength: "4000",
    maxOutputTokens: "1500",
  };
  const { values, invalid } = resolveDraft(DEFAULT_AI_SETTINGS, inputs);
  assert.deepEqual(invalid, ["threads"]);
  assert.equal(values.threads, DEFAULT_AI_SETTINGS.threads);
  const battery = applyPerformanceProfile(DEFAULT_AI_SETTINGS, "battery");
  const result = resolveDraft(battery, withoutProfileInputs(inputs));
  assert.deepEqual(result.values, { ...battery, temperature: 0.62 });
  assert.deepEqual(result.invalid, []);
  assert.equal(inputs.contextLength, "4000");
});
test("custom prompts and both presets have distinct labels", () => {
  assert.equal(
    promptLabel(SUPER_AI_SYSTEM_PROMPT_FULL),
    "aiAssistant.systemPromptFull",
  );
  assert.equal(
    promptLabel(SUPER_AI_SYSTEM_PROMPT_LIGHT),
    "aiAssistant.systemPromptLight",
  );
  assert.equal(
    promptLabel("A custom prompt"),
    "aiAssistant.preferences.custom",
  );
});
