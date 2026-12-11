import {
  initLlama,
  loadLlamaModelInfo,
  type LlamaContext,
  type NativeCompletionResult,
} from "llama.rn";
import type {
  AiGenerationParameters,
  AiGenerationResult,
  AiGenerationTerminationReason,
  AiInferenceStatus,
  AiMessage,
  AiModelLoadOptions,
  AiRuntimeInfo,
} from "@/utils/ai-assistant/types";
import {
  detectGgufModelProfile,
  getLlamaChatControls,
  type GgufModelProfile,
} from "./GgufModelProfile";
import type {
  AiGenerationCallbacks,
  InferenceEngine,
} from "./InferenceEngine";

const CONTEXT_SAFETY_MARGIN = 32;

function validateLoadOptions(options: AiModelLoadOptions): void {
  if (!Number.isInteger(options.contextLength) || options.contextLength < 256) {
    throw new Error("Context length must be an integer of at least 256.");
  }
  if (!Number.isInteger(options.threads) || options.threads < 1) {
    throw new Error("Thread count must be a positive integer.");
  }
}

function validateGenerationParameters(
  parameters: AiGenerationParameters,
): void {
  if (
    !Number.isFinite(parameters.temperature) ||
    parameters.temperature < 0 ||
    parameters.temperature > 2
  ) {
    throw new Error("Temperature must be between 0 and 2.");
  }
  if (
    !Number.isFinite(parameters.topP) ||
    parameters.topP <= 0 ||
    parameters.topP > 1
  ) {
    throw new Error("Top P must be greater than 0 and at most 1.");
  }
  if (!Number.isInteger(parameters.topK) || parameters.topK < 1) {
    throw new Error("Top K must be a positive integer.");
  }
  if (
    !Number.isInteger(parameters.maxTokens) ||
    parameters.maxTokens < 1 ||
    parameters.maxTokens > 8192
  ) {
    throw new Error(
      `Maximum output tokens must be an integer between 1 and 8192 (received ${String(parameters.maxTokens)}).`,
    );
  }
  if (
    !Number.isFinite(parameters.repetitionPenalty) ||
    parameters.repetitionPenalty < 0 ||
    parameters.repetitionPenalty > 2
  ) {
    throw new Error("Repetition penalty must be between 0 and 2.");
  }
  if (!Number.isInteger(parameters.threads) || parameters.threads < 1) {
    throw new Error("Thread count must be a positive integer.");
  }
}

function getTerminationReason(
  result: NativeCompletionResult,
): AiGenerationTerminationReason {
  if (result.context_full) return "context-full";
  if (result.stopped_limit > 0) return "output-limit";
  if (result.interrupted) return "interrupted";
  if (result.stopped_word || result.stopping_word) return "stop-sequence";
  if (result.stopped_eos) return "eos";
  return "unknown";
}

function mapResult(
  result: NativeCompletionResult,
  reasoningTokens: number | null,
  contextLength: number,
  promptTruncated: boolean,
): AiGenerationResult {
  const timings = result.timings;
  const promptTokens = timings.prompt_n;
  const generatedTokens = timings.predicted_n;
  const outputTokens =
    reasoningTokens === null
      ? null
      : Math.max(0, generatedTokens - reasoningTokens);
  const contextUsageTokens = promptTokens + generatedTokens;
  return {
    text: result.content || result.text,
    rawText: result.text,
    reasoningText: result.reasoning_content,
    interrupted: result.interrupted,
    truncated: result.truncated || promptTruncated,
    promptTruncated: result.truncated || promptTruncated,
    contextFull: result.context_full,
    stoppedByLimit: Boolean(result.stopped_limit),
    terminationReason: getTerminationReason(result),
    metrics: {
      promptTokens,
      generatedTokens,
      promptTokensPerSecond: timings.prompt_per_second,
      generatedTokensPerSecond: timings.predicted_per_second,
      totalMilliseconds:
        timings.prompt_ms + timings.predicted_ms,
      reasoningTokens,
      outputTokens,
      contextLength,
      contextUsagePercent: Math.min(
        100,
        (contextUsageTokens / contextLength) * 100,
      ),
      promptTruncated: result.truncated || promptTruncated,
      terminationReason: getTerminationReason(result),
    },
  };
}

export class LlamaInferenceEngine implements InferenceEngine {
  private context: LlamaContext | null = null;
  private modelProfile: GgufModelProfile | null = null;
  private runtimeInfo: AiRuntimeInfo | null = null;
  private contextLength = 0;
  private currentStatus: AiInferenceStatus = "idle";
  private statusListener: ((status: AiInferenceStatus) => void) | undefined;

  constructor(statusListener?: (status: AiInferenceStatus) => void) {
    this.statusListener = statusListener;
  }

  get status(): AiInferenceStatus {
    return this.currentStatus;
  }

  getRuntimeInfo(): AiRuntimeInfo | null {
    return this.runtimeInfo;
  }

  getModelProfile(): GgufModelProfile | null {
    return this.modelProfile;
  }

  private setStatus(status: AiInferenceStatus): void {
    this.currentStatus = status;
    this.statusListener?.(status);
  }

  async load(
    modelPath: string,
    options: AiModelLoadOptions,
  ): Promise<AiRuntimeInfo> {
    if (this.context) {
      throw new Error("Unload the active model before loading another one.");
    }
    if (!modelPath.trim()) {
      throw new Error("A model file is required.");
    }
    validateLoadOptions(options);
    this.setStatus("loading");
    this.modelProfile = null;

    try {
      const ggufMetadata = await loadLlamaModelInfo(modelPath);
      const context = await initLlama({
        model: modelPath,
        n_ctx: options.contextLength,
        n_threads: options.threads,
        n_gpu_layers: options.useGpu ? 99 : 0,
        use_mlock: true,
        use_mmap: true,
        kv_unified: true,
        flash_attn_type: "off",
      });
      this.context = context;
      this.contextLength = options.contextLength;
      this.modelProfile = detectGgufModelProfile(
        ggufMetadata,
        context.model.chatTemplates.jinja.default ||
          context.model.chatTemplates.jinja.toolUse,
      );
      const runtimeInfo: AiRuntimeInfo = {
        gpuEnabled: context.gpu,
        reasonNoGpu: context.reasonNoGPU,
        devices: context.devices ?? [],
        systemInfo: context.systemInfo,
      };
      this.runtimeInfo = runtimeInfo;
      this.setStatus("ready");
      return runtimeInfo;
    } catch (error) {
      this.modelProfile = null;
      this.contextLength = 0;
      this.setStatus("error");
      throw error;
    }
  }

  async unload(): Promise<void> {
    if (!this.context) {
      this.setStatus("idle");
      this.runtimeInfo = null;
      this.contextLength = 0;
      return;
    }
    this.setStatus("unloading");
    const context = this.context;
    this.context = null;
    this.modelProfile = null;
    this.contextLength = 0;
    try {
      await context.release();
      this.runtimeInfo = null;
      this.setStatus("idle");
    } catch (error) {
      this.setStatus("error");
      throw error;
    }
  }

  async generate(
    messages: readonly AiMessage[],
    parameters: AiGenerationParameters,
    callbacks: AiGenerationCallbacks,
  ): Promise<AiGenerationResult> {
    const context = this.context;
    if (!context) {
      throw new Error("Load a model before generating text.");
    }
    if (this.currentStatus === "generating") {
      throw new Error("A generation is already in progress.");
    }
    if (messages.length === 0) {
      throw new Error("At least one message is required.");
    }
    validateGenerationParameters(parameters);
    this.setStatus("generating");

    try {
      const profile = this.modelProfile ?? detectGgufModelProfile({}, false);
      const requestedControls = getLlamaChatControls(
        profile,
        parameters.thinkingMode ?? "auto",
        parameters.maxTokens,
      );
      const messagesForCompletion = messages.map((message) => ({ ...message }));
      const getPromptTokenCount = async () => {
        const formattedPrompt = await context.getFormattedChat(
          messagesForCompletion,
          undefined,
          {
            jinja: requestedControls.jinja,
            enable_thinking: requestedControls.enable_thinking,
            add_generation_prompt: true,
          },
        );
        return (await context.tokenize(formattedPrompt.prompt)).tokens.length;
      };
      let promptTokens = await getPromptTokenCount();
      let promptTruncated = Boolean(parameters.historyTruncated);
      while (
        promptTokens + CONTEXT_SAFETY_MARGIN >= this.contextLength
      ) {
        const latestUserIndex = messagesForCompletion.findLastIndex(
          (message) => message.role === "user",
        );
        const removableIndex = messagesForCompletion.findIndex(
          (message, index) =>
            index > 0 &&
            index !== latestUserIndex &&
            message.role !== "system",
        );
        if (removableIndex >= 0) {
          messagesForCompletion.splice(removableIndex, 1);
        } else {
          const summaryIndex = messagesForCompletion.findIndex(
            (message, index) => index > 0 && message.role === "system",
          );
          if (summaryIndex < 0) break;
          messagesForCompletion.splice(summaryIndex, 1);
        }
        promptTruncated = true;
        promptTokens = await getPromptTokenCount();
      }
      const availableOutputTokens =
        this.contextLength - promptTokens - CONTEXT_SAFETY_MARGIN;
      if (availableOutputTokens < 1) {
        throw new Error(
          "The rendered conversation leaves no room for an answer. Reduce the conversation or increase the model context length.",
        );
      }
      const maxTokens = Math.min(parameters.maxTokens, availableOutputTokens);
      const chatControls = getLlamaChatControls(
        profile,
        parameters.thinkingMode ?? "auto",
        maxTokens,
      );
      const result = await context.completion(
        {
          messages: messagesForCompletion,
          ...chatControls,
          n_predict: maxTokens,
          n_threads: parameters.threads,
          temperature: parameters.temperature,
          top_p: parameters.topP,
          top_k: parameters.topK,
          penalty_repeat: parameters.repetitionPenalty,
          add_generation_prompt: true,
        },
        (data) => {
          callbacks.onChunk({
            token: data.token,
            content: data.content,
          });
        },
      );
      let reasoningTokens: number | null = null;
      if (parameters.includeDiagnostics) {
        reasoningTokens = 0;
        if (result.reasoning_content.trim()) {
          try {
            reasoningTokens = (
              await context.tokenize(result.reasoning_content)
            ).tokens.length;
          } catch (error) {
            reasoningTokens = null;
            console.warn("Could not measure reasoning token usage:", error);
          }
        }
      }
      this.setStatus("ready");
      return mapResult(
        result,
        reasoningTokens,
        this.contextLength,
        promptTruncated,
      );
    } catch (error) {
      // Keep the loaded context usable after a generation failure.
      this.setStatus(this.context ? "ready" : "error");
      throw error;
    }
  }

  async stop(): Promise<void> {
    if (!this.context || this.currentStatus !== "generating") return;
    await this.context.stopCompletion();
  }
}
