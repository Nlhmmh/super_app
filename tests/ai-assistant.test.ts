import assert from "node:assert/strict";
import test from "node:test";
import { GenerationController } from "../services/ai-assistant/inference/GenerationController.ts";
import type { InferenceEngine } from "../services/ai-assistant/inference/InferenceEngine.ts";
import type {
  AiGenerationParameters,
  AiGenerationResult,
  AiRuntimeInfo,
} from "../utils/ai-assistant/types.ts";

const parameters: AiGenerationParameters = {
  temperature: 0.7,
  topP: 0.9,
  topK: 40,
  maxTokens: 128,
  repetitionPenalty: 1.1,
  threads: 4,
};

function createEngine(
  generate: InferenceEngine["generate"],
): InferenceEngine {
  return {
    status: "ready",
    load: async () => ({}) as AiRuntimeInfo,
    unload: async () => {},
    generate,
    stop: async () => {},
    getRuntimeInfo: () => null,
  };
}

test("generation controller batches streamed tokens into incremental updates", async () => {
  const engine = createEngine(async (_messages, _parameters, callbacks) => {
    callbacks.onToken("Hello");
    callbacks.onToken(" ");
    callbacks.onToken("world");
    return {
      text: "Hello world",
      interrupted: false,
      metrics: {
        promptTokens: 3,
        generatedTokens: 2,
        promptTokensPerSecond: 10,
        generatedTokensPerSecond: 5,
        totalMilliseconds: 400,
      },
    };
  });
  const controller = new GenerationController(engine);
  const updates: string[] = [];

  const result = await controller.generate(
    [{ role: "user", content: "Say hello" }],
    parameters,
    (update) => updates.push(update.text),
  );

  assert.equal(result?.text, "Hello world");
  assert.deepEqual(updates, ["", "Hello world", "Hello world"]);
});

test("generation controller preserves partial text when cancelled", async () => {
  let resolveGeneration!: (result: AiGenerationResult) => void;
  const engine = createEngine(
    async (_messages, _parameters, callbacks) =>
      new Promise<AiGenerationResult>((resolve) => {
        callbacks.onToken("partial");
        resolveGeneration = resolve;
      }),
  );
  const controller = new GenerationController(engine);
  const statuses: string[] = [];
  const promise = controller.generate(
    [{ role: "user", content: "Continue" }],
    parameters,
    (update) => statuses.push(update.status),
  );

  await controller.stop();
  resolveGeneration({
    text: "partial",
    interrupted: true,
    metrics: {
      promptTokens: 2,
      generatedTokens: 1,
      promptTokensPerSecond: 5,
      generatedTokensPerSecond: 2,
      totalMilliseconds: 500,
    },
  });
  await promise;

  assert.deepEqual(statuses, ["generating", "generating", "cancelled"]);
});

test("generation controller rejects concurrent generation", async () => {
  let resolveGeneration!: (result: AiGenerationResult) => void;
  const engine = createEngine(
    async () =>
      new Promise<AiGenerationResult>((resolve) => {
        resolveGeneration = resolve;
      }),
  );
  const controller = new GenerationController(engine);
  const first = controller.generate([], parameters, () => {});

  await assert.rejects(
    controller.generate([], parameters, () => {}),
    /already in progress/,
  );

  resolveGeneration({
    text: "",
    interrupted: false,
    metrics: {
      promptTokens: 0,
      generatedTokens: 0,
      promptTokensPerSecond: 0,
      generatedTokensPerSecond: 0,
      totalMilliseconds: 0,
    },
  });
  await first;
});
