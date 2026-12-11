export type AiInferenceStatus =
  | "idle"
  | "loading"
  | "ready"
  | "generating"
  | "unloading"
  | "error";

export type AiMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type AiGenerationParameters = {
  temperature: number;
  topP: number;
  topK: number;
  maxTokens: number;
  repetitionPenalty: number;
  threads: number;
  thinkingMode?: AiThinkingMode;
  includeDiagnostics?: boolean;
  historyTruncated?: boolean;
};

export type AiGenerationTerminationReason =
  | "eos"
  | "stop-sequence"
  | "output-limit"
  | "context-full"
  | "interrupted"
  | "unknown";

export function isAiGenerationTerminationReason(
  value: unknown,
): value is AiGenerationTerminationReason {
  return (
    value === "eos" ||
    value === "stop-sequence" ||
    value === "output-limit" ||
    value === "context-full" ||
    value === "interrupted" ||
    value === "unknown"
  );
}

export type AiGenerationMetrics = {
  promptTokens: number;
  generatedTokens: number;
  promptTokensPerSecond: number;
  generatedTokensPerSecond: number;
  totalMilliseconds: number;
  reasoningTokens?: number | null;
  outputTokens?: number | null;
  contextLength?: number;
  contextUsagePercent?: number;
  promptTruncated?: boolean;
  terminationReason?: AiGenerationTerminationReason;
};

export type AiGenerationResult = {
  text: string;
  rawText?: string;
  reasoningText?: string;
  interrupted: boolean;
  truncated?: boolean;
  contextFull?: boolean;
  stoppedByLimit?: boolean;
  terminationReason?: AiGenerationTerminationReason;
  promptTruncated?: boolean;
  metrics: AiGenerationMetrics;
};

export type AiRuntimeInfo = {
  gpuEnabled: boolean;
  reasonNoGpu: string;
  devices: readonly string[];
  systemInfo: string;
};

export type AiConversation = {
  id: string;
  title: string;
  summary: string;
  isPinned: boolean;
  createdAt: number;
  updatedAt: number;
};

export type AiMessageStatus =
  | "pending"
  | "streaming"
  | "complete"
  | "incomplete"
  | "cancelled"
  | "error";

export type AiStoredMessage = {
  id: string;
  conversationId: string;
  modelId: string | null;
  role: "user" | "assistant";
  content: string;
  tokenCount: number;
  status: AiMessageStatus;
  error: string | null;
  terminationReason?: AiGenerationTerminationReason | null;
  createdAt: number;
};

export type AiStreamingState = {
  conversationId: string | null;
  messageId: string | null;
  rawText: string;
  text: string;
  reasoning: string;
  isReasoningOpen: boolean;
  reasoningDurationMs: number | null;
  startedAt: number | null;
};

export type AiReasoningRecord = {
  content: string;
  durationMs: number;
};

export type AiModelStatus =
  | "not-installed"
  | "downloading"
  | "paused"
  | "validating"
  | "installed"
  | "loading"
  | "ready"
  | "failed";

export type AiModelRecord = {
  id: string;
  name: string;
  localPath: string | null;
  quantization: string;
  fileSize: number;
  checksumSha256: string | null;
  status: AiModelStatus;
  error: string | null;
  createdAt: number;
  updatedAt: number;
};

export type AiToolExecutionStatus =
  | "pending"
  | "complete"
  | "failed"
  | "cancelled";

export type AiToolExecution = {
  id: string;
  messageId: string;
  toolName: string;
  argumentsJson: string;
  resultJson: string | null;
  status: AiToolExecutionStatus;
  error: string | null;
  createdAt: number;
};

export type AiModelLoadOptions = {
  contextLength: number;
  threads: number;
  useGpu: boolean;
};

export type AiThinkingMode = "auto" | "enabled" | "disabled";

export type AiAssistantSettings = {
  systemPrompt: string;
  temperature: number;
  topP: number;
  topK: number;
  contextLength: number;
  maxOutputTokens: number;
  repetitionPenalty: number;
  threads: number;
  performanceProfile: "battery" | "balanced" | "performance";
  wifiOnlyDownloads: boolean;
  unloadWhenInactive: boolean;
  thinkingMode: AiThinkingMode;
  showReasoning: boolean;
  autoExpandReasoning: boolean;
  showDiagnostics: boolean;
};
