import {
  initLlama,
  loadLlamaModelInfo,
  type LlamaContext,
  type NativeCompletionResult,
} from "llama.rn";
import type {
  AiGenerationParameters,
  AiGenerationResult,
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

const DEFAULT_STOP_WORDS = [
  "</s>",
  "<|end|>",
  "<|eot_id|>",
  "<|end_of_text|>",
  "<|im_end|>",
  "<|EOT|>",
  "<|END_OF_TURN_TOKEN|>",
  "<|end_of_turn|>",
  "<|endoftext|>",
];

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
    parameters.maxTokens > 4096
  ) {
    throw new Error(
      `Maximum output tokens must be an integer between 1 and 4096 (received ${String(parameters.maxTokens)}).`,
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

function mapResult(result: NativeCompletionResult): AiGenerationResult {
  const timings = result.timings;
  return {
    text: result.content || result.text,
    reasoningText: result.reasoning_content,
    interrupted: result.interrupted,
    truncated: result.truncated,
    contextFull: result.context_full,
    stoppedByLimit: result.stopped_limit > 0,
    metrics: {
      promptTokens: timings.prompt_n,
      generatedTokens: timings.predicted_n,
      promptTokensPerSecond: timings.prompt_per_second,
      generatedTokensPerSecond: timings.predicted_per_second,
      totalMilliseconds:
        timings.prompt_ms + timings.predicted_ms,
    },
  };
}

export class LlamaInferenceEngine implements InferenceEngine {
  private context: LlamaContext | null = null;
  private modelProfile: GgufModelProfile | null = null;
  private runtimeInfo: AiRuntimeInfo | null = null;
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
      this.setStatus("error");
      throw error;
    }
  }

  async unload(): Promise<void> {
    if (!this.context) {
      this.setStatus("idle");
      this.runtimeInfo = null;
      return;
    }
    this.setStatus("unloading");
    const context = this.context;
    this.context = null;
    this.modelProfile = null;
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
      const chatControls = getLlamaChatControls(
        profile,
        parameters.thinkingMode ?? "auto",
        parameters.maxTokens,
      );
      const result = await context.completion(
        {
          messages: messages.map((message) => ({ ...message })),
          ...chatControls,
          n_predict: parameters.maxTokens,
          n_threads: parameters.threads,
          temperature: parameters.temperature,
          top_p: parameters.topP,
          top_k: parameters.topK,
          penalty_repeat: parameters.repetitionPenalty,
          stop: DEFAULT_STOP_WORDS,
          add_generation_prompt: true,
        },
        (data) => {
          callbacks.onChunk({
            token: data.token,
            content: data.content,
          });
        },
      );
      this.setStatus("ready");
      return mapResult(result);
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
