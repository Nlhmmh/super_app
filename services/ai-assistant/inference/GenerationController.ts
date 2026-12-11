import type {
  AiGenerationParameters,
  AiGenerationResult,
  AiMessage,
} from "@/utils/ai-assistant/types";
import type { InferenceEngine } from "./InferenceEngine";
import { normalizeStreamText } from "./StreamNormalizer.ts";
import { parseReasoningContent } from "./ReasoningParser.ts";

export type GenerationUpdate = {
  text: string;
  reasoning: string;
  rawText: string;
  status: "generating" | "complete" | "cancelled" | "error";
  result?: AiGenerationResult;
  error?: string;
  isReasoningOpen?: boolean;
  tokenLimitReached?: boolean;
};

export class GenerationController {
  private readonly engine: InferenceEngine;
  private active = false;
  private cancelled = false;
  private pendingRawText = "";
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private runId = 0;
  private readonly idleWaiters = new Set<() => void>();

  constructor(engine: InferenceEngine) {
    this.engine = engine;
  }

  get isGenerating(): boolean {
    return this.active;
  }

  async generate(
    messages: readonly AiMessage[],
    parameters: AiGenerationParameters,
    onUpdate: (update: GenerationUpdate) => void,
  ): Promise<AiGenerationResult | null> {
    if (this.active) {
      throw new Error("A generation is already in progress.");
    }
    this.active = true;
    this.cancelled = false;
    this.pendingRawText = "";
    const activeRunId = ++this.runId;
    onUpdate({
      text: "",
      reasoning: "",
      rawText: "",
      status: "generating",
      isReasoningOpen: false,
    });

    try {
      const result = await this.engine.generate(messages, parameters, {
        onChunk: (chunk) => {
          if (this.cancelled || activeRunId !== this.runId) return;
          this.pendingRawText = normalizeStreamText(this.pendingRawText, chunk);
          this.scheduleFlush(onUpdate, activeRunId);
        },
      });

      this.flushPendingUpdate(onUpdate, activeRunId, "generating");
      const status = this.cancelled || result.interrupted ? "cancelled" : "complete";
      // Use the runtime's final content when available, but keep parsed separation.
      const finalRaw = normalizeStreamText(this.pendingRawText, result.text || this.pendingRawText);
      const finalParsed = parseReasoningContent(finalRaw);
      const finalReasoning = result.reasoningText?.trim()
        ? result.reasoningText
        : finalParsed.reasoning;
      const tokenLimitReached =
        status === "complete" &&
        !finalParsed.answer.trim() &&
        Boolean(finalReasoning.trim()) &&
        Boolean(result.truncated || result.contextFull || result.stoppedByLimit);
      onUpdate({
        text: finalParsed.answer,
        reasoning: finalReasoning,
        rawText: finalRaw,
        status,
        result,
        isReasoningOpen: false,
        tokenLimitReached,
      });
      return result;
    } catch (error) {
      this.flushPendingUpdate(onUpdate, activeRunId, "generating");
      const parsed = parseReasoningContent(this.pendingRawText);
      const message = error instanceof Error ? error.message : "Generation failed.";
      onUpdate({
        text: parsed.answer,
        reasoning: parsed.reasoning,
        rawText: this.pendingRawText,
        status: "error",
        error: message,
        isReasoningOpen: false,
      });
      throw error;
    } finally {
      if (this.flushTimer) {
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
      }
      if (activeRunId === this.runId) {
        this.active = false;
        this.cancelled = false;
        this.idleWaiters.forEach((resolve) => resolve());
        this.idleWaiters.clear();
      }
    }
  }

  async stop(): Promise<void> {
    if (!this.active) return;
    this.cancelled = true;
    await this.engine.stop();
    if (!this.active) return;
    await new Promise<void>((resolve) => this.idleWaiters.add(resolve));
  }

  private scheduleFlush(
    onUpdate: (update: GenerationUpdate) => void,
    activeRunId: number,
  ): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushPendingUpdate(onUpdate, activeRunId, "generating");
    }, 40);
  }

  private flushPendingUpdate(
    onUpdate: (update: GenerationUpdate) => void,
    activeRunId: number,
    status: GenerationUpdate["status"],
  ): void {
    if (activeRunId !== this.runId) return;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    const parsed = parseReasoningContent(this.pendingRawText);
    onUpdate({
      text: parsed.answer,
      reasoning: parsed.reasoning,
      rawText: this.pendingRawText,
      status,
      isReasoningOpen: parsed.isReasoningOpen,
    });
  }
}
