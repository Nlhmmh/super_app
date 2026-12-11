import assert from "node:assert/strict";
import test from "node:test";
import { GenerationController } from "../services/ai-assistant/inference/GenerationController.ts";
import type { InferenceEngine } from "../services/ai-assistant/inference/InferenceEngine.ts";
import type {
  AiGenerationParameters,
  AiRuntimeInfo,
} from "../utils/ai-assistant/types.ts";

test("preserves partial output and reports native output-limit termination", async () => {
  const engine: InferenceEngine = {
    status: "ready",
    load: async () => ({}) as AiRuntimeInfo,
    unload: async () => {},
    generate: async () => ({
      text: "",
      rawText: "<think>repeating reasoning without a closing tag",
      interrupted: false,
      stoppedByLimit: true,
      terminationReason: "output-limit",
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
    status?: string;
    terminationReason?: string;
    text?: string;
  }[] = [];

  await controller.generate(
    [{ role: "user", content: "Answer briefly" }],
    parameters,
    (update) => updates.push(update),
  );

  assert.equal(updates.at(-1)?.isReasoningOpen, false);
  assert.equal(updates.at(-1)?.status, "incomplete");
  assert.equal(updates.at(-1)?.terminationReason, "output-limit");
  assert.equal(updates.at(-1)?.text, "");
});

test("does not mistake prompt truncation for an output-limit stop", async () => {
  const engine: InferenceEngine = {
    status: "ready",
    load: async () => ({}) as AiRuntimeInfo,
    unload: async () => {},
    generate: async () => ({
      text: "A complete answer.",
      rawText: "A complete answer.",
      interrupted: false,
      truncated: true,
      promptTruncated: true,
      metrics: {
        promptTokens: 2,
        generatedTokens: 4,
        promptTokensPerSecond: 5,
        generatedTokensPerSecond: 2,
        totalMilliseconds: 500,
      },
    }),
    stop: async () => {},
    getRuntimeInfo: () => null,
  };
  const updates: string[] = [];

  await new GenerationController(engine).generate(
    [{ role: "user", content: "Answer briefly" }],
    {
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      maxTokens: 128,
      repetitionPenalty: 1.1,
      threads: 4,
    },
    (update) => updates.push(update.status),
  );

  assert.equal(updates.at(-1), "complete");
});
