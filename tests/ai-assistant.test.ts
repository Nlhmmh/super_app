import assert from "node:assert/strict";
import test from "node:test";
import { GenerationController } from "../services/ai-assistant/inference/GenerationController.ts";
import { appendWithoutOverlap } from "../services/ai-assistant/inference/StreamNormalizer.ts";
import { applySavedAssistantMessage } from "../services/ai-assistant/conversation/ChatMessageSnapshot.ts";
import { buildConversationContext } from "../services/ai-assistant/conversation/ContextManager.ts";
import { DEFAULT_AI_SETTINGS } from "../services/ai-assistant/aiSettingsStore.ts";
import type { InferenceEngine } from "../services/ai-assistant/inference/InferenceEngine.ts";
import type {
  AiGenerationParameters,
  AiGenerationResult,
  AiRuntimeInfo,
  AiStoredMessage,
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
    callbacks.onChunk({ token: "Hello" });
    callbacks.onChunk({ token: " " });
    callbacks.onChunk({ token: "world" });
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

test("generation controller trusts the final native snapshot over streamed chunks", async () => {
  const engine = createEngine(async (_messages, _parameters, callbacks) => {
    callbacks.onChunk({ token: "A partial" });
    return {
      text: "A partial answer.",
      rawText: "A partial answer.",
      interrupted: false,
      metrics: {
        promptTokens: 3,
        generatedTokens: 4,
        promptTokensPerSecond: 10,
        generatedTokensPerSecond: 5,
        totalMilliseconds: 400,
      },
    };
  });
  const updates: string[] = [];

  await new GenerationController(engine).generate(
    [{ role: "user", content: "Answer" }],
    parameters,
    (update) => updates.push(update.text),
  );

  assert.equal(updates.at(-1), "A partial answer.");
});

test("continuation appends only the non-overlapping suffix", () => {
  assert.equal(
    appendWithoutOverlap("The answer is", "is complete."),
    "The answer is complete.",
  );
  assert.equal(appendWithoutOverlap("Partial.", " Continued."), "Partial. Continued.");
});

test("context budgeting reserves output while keeping the newest history", () => {
  const history = [
    {
      id: "old",
      conversationId: "conversation",
      modelId: null,
      role: "user" as const,
      content: "old ".repeat(600),
      tokenCount: 600,
      status: "complete" as const,
      error: null,
      createdAt: 1,
    },
    {
      id: "recent",
      conversationId: "conversation",
      modelId: null,
      role: "assistant" as const,
      content: "A useful recent answer.",
      tokenCount: 5,
      status: "complete" as const,
      error: null,
      createdAt: 2,
    },
  ];
  const context = buildConversationContext(
    history,
    "Summarize this.",
    {
      ...DEFAULT_AI_SETTINGS,
      systemPrompt: "System prompt.",
      contextLength: 1024,
      maxOutputTokens: 512,
    },
  );

  assert.equal(context.outputTokenBudget, 512);
  assert.ok(
    context.estimatedTokens + context.outputTokenBudget + 128 <= 1024,
  );
  assert.ok(context.messages.some((message) => message.content === "A useful recent answer."));
  assert.ok(!context.messages.some((message) => message.content.startsWith("old ")));
});

test("large current messages reduce the output budget instead of being rejected", () => {
  const prompt = "important ".repeat(200);
  const context = buildConversationContext(
    [],
    prompt,
    {
      ...DEFAULT_AI_SETTINGS,
      systemPrompt: "System prompt.",
      contextLength: 1024,
      maxOutputTokens: 512,
    },
  );

  assert.ok(context.outputTokenBudget < 512);
  assert.ok(context.outputTokenBudget >= 128);
  assert.ok(context.messages.some((message) => message.content === prompt));
});

test("generation controller preserves partial text when cancelled", async () => {
  let resolveGeneration!: (result: AiGenerationResult) => void;
  const engine = createEngine(
    async (_messages, _parameters, callbacks) =>
      new Promise<AiGenerationResult>((resolve) => {
        callbacks.onChunk({ token: "partial" });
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

  const stopPromise = controller.stop();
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
  await Promise.all([promise, stopPromise]);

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

test("the completed Earth answer replaces the older on-screen draft at handoff", () => {
  const user = {
    id: "question",
    conversationId: "earth-chat",
    modelId: null,
    role: "user",
    content: "What is earth",
    tokenCount: 3,
    status: "complete",
    error: null,
    createdAt: 1,
  } satisfies AiStoredMessage;
  const staleReply: AiStoredMessage = {
    ...user,
    id: "reply",
    role: "assistant",
    content: "The Earth is our home planet—a unique spherical body orbit",
    status: "streaming",
    createdAt: 2,
  };
  const savedReply: AiStoredMessage = {
    ...staleReply,
    content: "The Earth is our home planet—a unique spherical body orbiting the Sun in our solar system. It has a solid surface.",
    status: "complete",
    terminationReason: "eos",
  };
  const rows = [user, staleReply];

  assert.deepEqual(applySavedAssistantMessage(rows, "earth-chat", savedReply), [user, savedReply]);
  assert.equal(rows[1], staleReply);
  assert.equal(applySavedAssistantMessage(rows, "other-chat", savedReply), rows);
  const afterDelete = [user];
  assert.equal(applySavedAssistantMessage(afterDelete, "earth-chat", savedReply), afterDelete);
});
