import assert from "node:assert/strict";
import test from "node:test";
import { GenerationController } from "../services/ai-assistant/inference/GenerationController.ts";
import type { InferenceEngine } from "../services/ai-assistant/inference/InferenceEngine.ts";
import type {
  AiGenerationParameters,
  AiRuntimeInfo,
} from "../utils/ai-assistant/types.ts";

test("closes incomplete reasoning and reports an exhausted output limit", async () => {
  const engine: InferenceEngine = {
    status: "ready",
    load: async () => ({}) as AiRuntimeInfo,
    unload: async () => {},
    generate: async () => ({
      text: "<think>repeating reasoning without a closing tag",
      interrupted: false,
      truncated: true,
      metrics: {
        promptTokens: 2,
        generatedTokens: 128,
        promptTokensPerSecond: 5,
        generatedTokensPerSecond: 2,
        totalMilliseconds: 500,
      },
    }),
    stop: async () => {},
    getRuntimeInfo: () => null,
  };
  const controller = new GenerationController(engine);
  const parameters: AiGenerationParameters = {
    temperature: 0.7,
    topP: 0.9,
    topK: 40,
    maxTokens: 128,
    repetitionPenalty: 1.1,
    threads: 4,
  };
  const updates: {
    isReasoningOpen?: boolean;
    tokenLimitReached?: boolean;
  }[] = [];

  await controller.generate(
    [{ role: "user", content: "Answer briefly" }],
    parameters,
    (update) => updates.push(update),
  );

  assert.equal(updates.at(-1)?.isReasoningOpen, false);
  assert.equal(updates.at(-1)?.tokenLimitReached, true);
});
