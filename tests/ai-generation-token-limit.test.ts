import assert from "node:assert/strict";
import test from "node:test";
import { GenerationController, type GenerationUpdate } from "../services/ai-assistant/inference/GenerationController.ts";
import type { InferenceEngine } from "../services/ai-assistant/inference/InferenceEngine.ts";
import type {
  AiGenerationParameters,
  AiGenerationResult,
  AiMessage,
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

test("never exposes reasoning tags from the native result fallback", async () => {
  const engine: InferenceEngine = {
    status: "ready",
    load: async () => ({}) as AiRuntimeInfo,
    unload: async () => {},
    generate: async () => ({
      text: "<think>private reasoning without a closing tag",
      rawText: "",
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
  let finalUpdate:
    | { text: string; reasoning: string; status: string }
    | undefined;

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
    (update) => {
      if (update.status !== "generating") finalUpdate = update;
    },
  );

  assert.equal(finalUpdate?.text, "");
  assert.equal(finalUpdate?.reasoning, "private reasoning without a closing tag");
  assert.equal(finalUpdate?.status, "incomplete");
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

test("uses the final native answer when raw output starts inside reasoning", async () => {
  const updates = await generateNativeReasoningResponse("The complete answer.");
  const final = updates.at(-1);
  assert.equal(final?.text, "The complete answer.");
  assert.equal(final?.reasoning, "Working through the question.");
  assert.equal(final?.status, "complete");
  assert.ok(updates.some((update) => update.isReasoningOpen && !update.text));
});

test("marks a reasoning-only end of response as incomplete", async () => {
  const updates = await generateNativeReasoningResponse("");
  const final = updates.at(-1);
  assert.equal(final?.text, "");
  assert.equal(final?.reasoning, "Working through the question.");
  assert.equal(final?.status, "incomplete");
  assert.equal(final?.terminationReason, "eos");
});

async function generateNativeReasoningResponse(answer: string) {
  const reasoning = "Working through the question.";
  const engine: InferenceEngine = {
    status: "ready",
    load: async () => ({}) as AiRuntimeInfo,
    unload: async () => {},
    generate: async (_messages, _parameters, { onChunk }) => {
      onChunk({ accumulatedText: reasoning, reasoning });
      return {
        text: answer,
        rawText: answer ? `${reasoning}</think>\n${answer}` : reasoning,
        reasoningText: reasoning,
        interrupted: false,
        terminationReason: "eos",
        metrics: {
          promptTokens: 136,
          generatedTokens: 20,
          promptTokensPerSecond: 10,
          generatedTokensPerSecond: 15,
          totalMilliseconds: 2_000,
        },
      };
    },
    stop: async () => {},
    getRuntimeInfo: () => null,
  };
  const updates: GenerationUpdate[] = [];
  await new GenerationController(engine).generate(
    [{ role: "user", content: "Answer briefly" }],
    {
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      maxTokens: 512,
      repetitionPenalty: 1.1,
      threads: 4,
    },
    (update) => updates.push(update),
  );
  return updates;
}

test("retains the raw answer suffix when the final native parser returns a prefix", async () => {
  const { updates, calls } = await runThinkingResponse([
    {
      text: "The first step",
      rawText: "Working it out.</think>\nThe first step is to open Settings.",
      reasoningText: "Working it out.",
    },
  ]);

  assert.equal(updates.at(-1)?.text, "The first step is to open Settings.");
  assert.equal(updates.at(-1)?.status, "complete");
  assert.equal(calls.length, 1);
});

test("preserves the full answer under a Markdown final answer heading", async () => {
  const { updates, calls } = await runThinkingResponse([
    {
      text: "Open Settings",
      rawText: "Thinking Process:\nPlan the steps.\n**Final Answer**:\nOpen Settings and select Wi-Fi.",
    },
  ]);

  assert.equal(calls.length, 1);
  assert.equal(updates.at(-1)?.text, "Open Settings and select Wi-Fi.");
  assert.equal(updates.at(-1)?.reasoning, "Plan the steps.");
  assert.equal(updates.at(-1)?.status, "complete");
});

test("continues a thinking response that ends before its list starts", async () => {
  const { updates, calls } = await runThinkingResponse([
    { text: "Follow these steps:", reasoningText: "Planning the steps." },
    { text: "1. Open Settings.\n2. Select Wi-Fi." },
  ]);

  assert.deepEqual(calls.map((call) => call.mode), ["enabled", "disabled"]);
  assert.equal(calls[1].messages.at(-2)?.content, "Follow these steps:");
  assert.equal(updates.at(-1)?.text, "Follow these steps:\n1. Open Settings.\n2. Select Wi-Fi.");
  assert.equal(updates.at(-1)?.reasoning, "Planning the steps.");
  assert.equal(updates.at(-1)?.status, "complete");
  assert.equal(updates.filter((update) => update.status !== "generating").length, 1);
});

test("retries a reasoning-only response once and offers Continue if it still ends early", async () => {
  const { updates, calls } = await runThinkingResponse([
    { text: "", reasoningText: "Working it out." },
    { text: "The answer is:" },
  ]);

  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].messages, calls[0].messages);
  assert.equal(updates.at(-1)?.text, "The answer is:");
  assert.equal(updates.at(-1)?.status, "incomplete");
  assert.equal(updates.at(-1)?.terminationReason, "eos");
});

test("preserves the partial answer if the automatic continuation fails", async () => {
  const { updates, calls } = await runThinkingResponse([
    { text: "Start with the following:", reasoningText: "Working it out." },
    new Error("The model context could not continue"),
  ]);

  assert.equal(calls.length, 2);
  assert.equal(updates.at(-1)?.text, "Start with the following:");
  assert.equal(updates.at(-1)?.status, "incomplete");
});

test("accepts a complete short thinking answer without requiring punctuation", async () => {
  const { updates, calls } = await runThinkingResponse([
    { text: "Wellington", reasoningText: "Identifying the capital." },
  ]);

  assert.equal(calls.length, 1);
  assert.equal(updates.at(-1)?.text, "Wellington");
  assert.equal(updates.at(-1)?.status, "complete");
});

async function runThinkingResponse(
  outputs: (Pick<AiGenerationResult, "text" | "rawText" | "reasoningText"> | Error)[],
) {
  const calls: { messages: readonly AiMessage[]; mode?: AiGenerationParameters["thinkingMode"] }[] = [];
  const updates: GenerationUpdate[] = [];
  const engine: InferenceEngine = {
    status: "ready",
    load: async () => ({}) as AiRuntimeInfo,
    unload: async () => {},
    generate: async (messages, parameters) => {
      const output = outputs[calls.length];
      calls.push({ messages, mode: parameters.thinkingMode });
      if (output instanceof Error) throw output;
      assert.ok(output, "unexpected extra generation");
      return {
        ...output,
        rawText: output.rawText ?? output.text,
        interrupted: false,
        terminationReason: "eos",
        metrics: {
          promptTokens: 136,
          generatedTokens: 20,
          promptTokensPerSecond: 10,
          generatedTokensPerSecond: 15,
          totalMilliseconds: 2_000,
        },
      };
    },
    stop: async () => {},
    getRuntimeInfo: () => null,
  };

  await new GenerationController(engine).generate(
    [{ role: "user", content: "Answer briefly" }],
    {
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      maxTokens: 512,
      repetitionPenalty: 1.1,
      threads: 4,
      thinkingMode: "enabled",
    },
    (update) => updates.push(update),
  );
  return { updates, calls };
}

test("cancelling automatic continuation keeps the original partial answer", { timeout: 1_000 }, async () => {
  let startContinuation!: () => void;
  const continuationStarted = new Promise<void>((resolve) => {
    startContinuation = resolve;
  });
  let finishContinuation!: (result: AiGenerationResult) => void;
  const metrics = {
    promptTokens: 136,
    generatedTokens: 20,
    promptTokensPerSecond: 10,
    generatedTokensPerSecond: 15,
    totalMilliseconds: 2_000,
  };
  const engine: InferenceEngine = {
    status: "ready",
    load: async () => ({}) as AiRuntimeInfo,
    unload: async () => {},
    generate: async (_messages, parameters) => {
      if (parameters.thinkingMode === "enabled") {
        return {
          text: "Follow these steps:",
          interrupted: false,
          terminationReason: "eos",
          metrics,
        };
      }
      return new Promise<AiGenerationResult>((resolve) => {
        finishContinuation = resolve;
        startContinuation();
      });
    },
    stop: async () => {
      finishContinuation({ text: "", interrupted: true, metrics });
    },
    getRuntimeInfo: () => null,
  };
  const controller = new GenerationController(engine);
  const updates: GenerationUpdate[] = [];
  const generation = controller.generate(
    [{ role: "user", content: "Explain the steps" }],
    {
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      maxTokens: 512,
      repetitionPenalty: 1.1,
      threads: 4,
      thinkingMode: "enabled",
    },
    (update) => updates.push(update),
  );

  await continuationStarted;
  await Promise.all([generation, controller.stop()]);
  assert.equal(updates.at(-1)?.status, "cancelled");
  assert.equal(updates.at(-1)?.text, "Follow these steps:");
  assert.equal(controller.isGenerating, false);
});
