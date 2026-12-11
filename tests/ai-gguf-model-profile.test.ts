import assert from "node:assert/strict";
import test from "node:test";
import {
  applyModelSamplingDefaults,
  detectGgufModelProfile,
  getLlamaChatControls,
  getThinkingTokenAllowance,
} from "../services/ai-assistant/inference/GgufModelProfile.ts";

const qwen35Metadata = {
  "general.architecture": "qwen3_5",
  "general.name": "Qwen3.5 2B",
  "tokenizer.chat_template": "{% if enable_thinking %}think{% endif %}",
};

test("detects Qwen 3.5 and embedded chat templates from GGUF metadata", () => {
  const profile = detectGgufModelProfile(qwen35Metadata, true);

  assert.equal(profile.family, "qwen3.5");
  assert.equal(profile.architecture, "qwen3_5");
  assert.equal(profile.usesEmbeddedChatTemplate, true);
});

test("disables Qwen 3.5 thinking by default and budgets enabled thinking", () => {
  const profile = detectGgufModelProfile(qwen35Metadata, true);
  const automatic = getLlamaChatControls(profile, "auto", 512, 512);
  const enabled = getLlamaChatControls(profile, "enabled", 736, 512);
  const missingMetadataProfile = detectGgufModelProfile(
    { "general.architecture": "qwen3_5", "general.name": "Qwen3.5 4B" },
    true,
  );
  const metadataIndependentBudget = getLlamaChatControls(
    missingMetadataProfile,
    "enabled",
    4000,
    3776,
  );

  assert.equal(automatic.jinja, true);
  assert.equal(automatic.enable_thinking, false);
  assert.equal(enabled.enable_thinking, true);
  assert.equal(enabled.thinking_budget_tokens, 192);
  assert.ok(enabled.thinking_budget_message);
  assert.equal(metadataIndependentBudget.thinking_budget_tokens, 192);
  assert.equal(enabled.dry_multiplier, 0.8);
  assert.equal(getThinkingTokenAllowance(profile, "enabled"), 224);
  assert.equal(getThinkingTokenAllowance(profile, "auto"), 0);
  assert.equal(getThinkingTokenAllowance(profile, "disabled"), 0);
  assert.equal(getLlamaChatControls(profile, "enabled", 612, 512).thinking_budget_tokens, 68);
  assert.equal(getLlamaChatControls(profile, "enabled", 512, 512).thinking_budget_tokens, 0);
});

test("preserves Qwen 3 defaults and user sampling overrides", () => {
  const qwen3 = detectGgufModelProfile(
    { "general.architecture": "qwen3", "general.name": "Qwen3 0.6B" },
    false,
  );
  const defaults = {
    temperature: 0.7,
    topP: 0.9,
    topK: 40,
    repetitionPenalty: 1.1,
  };

  assert.equal(qwen3.family, "qwen3");
  assert.equal(getLlamaChatControls(qwen3, "auto", 512, 512).enable_thinking, undefined);
  assert.deepEqual(applyModelSamplingDefaults(defaults, "qwen3"), defaults);
  assert.deepEqual(
    applyModelSamplingDefaults(defaults, "qwen3.5"),
    { temperature: 0.6, topP: 0.85, topK: 20, repetitionPenalty: 1.15 },
  );
  assert.deepEqual(
    applyModelSamplingDefaults(
      { ...defaults, temperature: 0.45, topK: 12 },
      "qwen3.5",
    ),
    { ...defaults, temperature: 0.45, topK: 12, topP: 0.85, repetitionPenalty: 1.15 },
  );
});
