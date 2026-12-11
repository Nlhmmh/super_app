import type {
  AiGenerationParameters,
  AiGenerationResult,
  AiGenerationTerminationReason,
  AiMessage,
} from "@/utils/ai-assistant/types";
import type { InferenceEngine } from "./InferenceEngine";
import { normalizeStreamText } from "./StreamNormalizer.ts";
import { parseReasoningContent } from "./ReasoningParser.ts";
import {
  endedBeforeAnswerFinished,
  joinResponseContinuation,
  resolveFinalAnswer,
} from "./ResponseCompletion.ts";

export type GenerationUpdate = {
  text: string;
  reasoning: string;
  rawText: string;
  status: "generating" | "complete" | "incomplete" | "cancelled" | "error";
  result?: AiGenerationResult;
  error?: string;
  terminationReason?: AiGenerationTerminationReason;
  isReasoningOpen?: boolean;
};

export class GenerationController {
  private readonly engine: InferenceEngine;
  private active = false;
  private cancelled = false;
  private pendingRawText = "";
  private pendingNativeReasoning = "";
  private pendingNativeAnswer = "";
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
    const activeRunId = ++this.runId;
    onUpdate({
      text: "",
      reasoning: "",
      rawText: "",
      status: "generating",
      isReasoningOpen: false,
    });

    try {
      const first = await this.generateAttempt(
        messages,
        parameters,
        onUpdate,
        activeRunId,
      );
      if (
        !this.cancelled &&
        first.status !== "cancelled" &&
        parameters.thinkingMode === "enabled" &&
        endedBeforeAnswerFinished(first.text, first.terminationReason)
      ) {
        const recovered = await this.continueEarlyResponse(
          first,
          messages,
          parameters,
          onUpdate,
          activeRunId,
        );
        onUpdate(recovered);
        return recovered.result ?? null;
      }
      onUpdate(first);
      return first.result ?? null;
    } catch (error) {
      this.flushPendingUpdate(onUpdate, activeRunId, "generating");
      const pending = this.getPendingResponse();
      const message = error instanceof Error ? error.message : "Generation failed.";
      const terminationReason = /context (?:is )?full/i.test(message)
        ? "context-full"
        : undefined;
      onUpdate({
        ...pending,
        status: this.cancelled ? "cancelled" : terminationReason ? "incomplete" : "error",
        error: this.cancelled || terminationReason ? undefined : message,
        terminationReason,
        isReasoningOpen: false,
      });
      if (this.cancelled || terminationReason) return null;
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

  private async generateAttempt(
    messages: readonly AiMessage[],
    parameters: AiGenerationParameters,
    onUpdate: (update: GenerationUpdate) => void,
    activeRunId: number,
  ): Promise<GenerationUpdate> {
    this.pendingRawText = "";
    this.pendingNativeReasoning = "";
    this.pendingNativeAnswer = "";
    let receivingChunks = true;
    const result = await this.engine
      .generate(messages, parameters, {
        onChunk: (chunk) => {
          if (!receivingChunks || this.cancelled || activeRunId !== this.runId) return;
          this.pendingRawText =
            chunk.accumulatedText ??
            normalizeStreamText(this.pendingRawText, chunk);
          if (chunk.reasoning) this.pendingNativeReasoning = chunk.reasoning;
          if (this.pendingNativeReasoning && chunk.content !== undefined) {
            this.pendingNativeAnswer = chunk.content;
          }
          this.scheduleFlush(onUpdate, activeRunId);
        },
      })
      .finally(() => {
        receivingChunks = false;
      });

    this.flushPendingUpdate(onUpdate, activeRunId, "generating");
    const terminationReason =
      result.terminationReason ??
      (result.contextFull
        ? "context-full"
        : result.stoppedByLimit
          ? "output-limit"
          : result.interrupted
            ? "interrupted"
            : "unknown");
    const finalRaw = result.rawText !== undefined
      ? result.rawText || this.pendingRawText
      : normalizeStreamText(this.pendingRawText, result.text || this.pendingRawText);
    const finalParsed = parseReasoningContent(finalRaw, { streaming: false });
    const resultParsed = result.text !== finalRaw
      ? parseReasoningContent(result.text, { streaming: false })
      : finalParsed;
    const nativeReasoning = result.reasoningText?.trim();
    const hasNativeReasoning = Boolean(nativeReasoning || this.pendingNativeReasoning);
    let finalAnswer = resultParsed.answer || finalParsed.answer;
    if (hasNativeReasoning) {
      finalAnswer = resolveFinalAnswer(
        finalRaw,
        nativeReasoning ? result.text : "",
        this.pendingNativeAnswer,
      );
    } else if (
      finalParsed.hasReasoning &&
      !finalParsed.isReasoningOpen &&
      finalParsed.answer.trimStart().startsWith(finalAnswer.trim())
    ) {
      finalAnswer = finalParsed.answer;
    }
    const finalReasoning =
      result.reasoningText?.trim()
        ? result.reasoningText
        : this.pendingNativeReasoning || finalParsed.reasoning || resultParsed.reasoning;
    const status =
      this.cancelled || result.interrupted
        ? "cancelled"
        : terminationReason === "output-limit" ||
            terminationReason === "context-full" ||
            !finalAnswer.trim()
          ? "incomplete"
          : "complete";
    return {
      text: finalAnswer,
      reasoning: finalReasoning,
      rawText: finalRaw,
      status,
      result: { ...result, text: finalAnswer },
      terminationReason,
      isReasoningOpen: false,
    };
  }

  private async continueEarlyResponse(
    first: GenerationUpdate,
    messages: readonly AiMessage[],
    parameters: AiGenerationParameters,
    onUpdate: (update: GenerationUpdate) => void,
    activeRunId: number,
  ): Promise<GenerationUpdate> {
    const continuationMessages: AiMessage[] = first.text.trim()
      ? [
          ...messages,
          { role: "assistant", content: first.text },
          {
            role: "user",
            content: "Finish the previous answer from where it stopped. Return only the missing continuation.",
          },
        ]
      : [...messages];
    const merge = (update: GenerationUpdate): GenerationUpdate => {
      const text = joinResponseContinuation(first.text, update.text);
      const reasoning = first.reasoning || update.reasoning;
      const result = update.result;
      return {
        ...update,
        text,
        reasoning,
        result: result && {
          ...result,
          text,
          reasoningText: reasoning,
          metrics: { ...result.metrics },
        },
      };
    };

    onUpdate({ ...first, status: "generating", result: undefined });
    if (this.cancelled) return { ...first, status: "cancelled" };
    try {
      const continuation = await this.generateAttempt(
        continuationMessages,
        { ...parameters, thinkingMode: "disabled" },
        (update) => onUpdate(merge(update)),
        activeRunId,
      );
      const recovered = merge(continuation);
      if (continuation.status === "cancelled") return recovered;
      if (recovered.text.trim() === first.text.trim()) return { ...first, status: "incomplete" };
      if (recovered.result && first.result) {
        const { metrics } = recovered.result;
        const initial = first.result.metrics;
        metrics.reasoningTokens = initial.reasoningTokens ?? metrics.reasoningTokens;
        if (initial.outputTokens != null && metrics.outputTokens != null) {
          metrics.outputTokens += initial.outputTokens;
        }
        metrics.totalMilliseconds += initial.totalMilliseconds;
        if (metrics.generatedTokensPerSecond > 0 && initial.generatedTokensPerSecond > 0) {
          const generatedSeconds =
            metrics.generatedTokens / metrics.generatedTokensPerSecond +
            initial.generatedTokens / initial.generatedTokensPerSecond;
          if (generatedSeconds > 0) {
            metrics.generatedTokensPerSecond =
              (metrics.generatedTokens + initial.generatedTokens) / generatedSeconds;
          }
        }
        metrics.generatedTokens += initial.generatedTokens;
      }
      return endedBeforeAnswerFinished(recovered.text, recovered.terminationReason)
        ? { ...recovered, status: "incomplete" }
        : recovered;
    } catch {
      const partial = this.getPendingResponse();
      return {
        ...first,
        text: joinResponseContinuation(first.text, partial.text),
        status: this.cancelled ? "cancelled" : "incomplete",
      };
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
    onUpdate({ ...this.getPendingResponse(), status });
  }

  private getPendingResponse() {
    if (this.pendingNativeReasoning) {
      return {
        text: this.pendingNativeAnswer,
        reasoning: this.pendingNativeReasoning,
        rawText: this.pendingRawText,
        isReasoningOpen: !this.pendingNativeAnswer.trim(),
      };
    }
    const parsed = parseReasoningContent(this.pendingRawText);
    return {
      text: parsed.answer,
      reasoning: parsed.reasoning,
      rawText: this.pendingRawText,
      isReasoningOpen: parsed.isReasoningOpen,
    };
  }
}
