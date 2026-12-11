import type {
  AiGenerationParameters,
  AiGenerationResult,
  AiInferenceStatus,
  AiMessage,
  AiModelLoadOptions,
  AiRuntimeInfo,
} from "@/utils/ai-assistant/types";

export type AiGenerationChunk = {
  token?: string;
  content?: string;
  reasoning?: string;
  accumulatedText?: string;
};

export type AiGenerationCallbacks = {
  onChunk: (chunk: AiGenerationChunk) => void;
  onStatusChange?: (status: AiInferenceStatus) => void;
};

export interface InferenceEngine {
  readonly status: AiInferenceStatus;
  load(modelPath: string, options: AiModelLoadOptions): Promise<AiRuntimeInfo>;
  unload(): Promise<void>;
  generate(
    messages: readonly AiMessage[],
    parameters: AiGenerationParameters,
    callbacks: AiGenerationCallbacks,
  ): Promise<AiGenerationResult>;
  stop(): Promise<void>;
  getRuntimeInfo(): AiRuntimeInfo | null;
}
