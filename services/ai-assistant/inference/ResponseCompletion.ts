import type { AiGenerationTerminationReason } from "@/utils/ai-assistant/types";
import { appendWithoutOverlap } from "./StreamNormalizer.ts";
import { parseReasoningContent } from "./ReasoningParser.ts";

export function resolveFinalAnswer(
  raw: string,
  nativeAnswer: string,
  streamedAnswer: string,
): string {
  // The chat template can place the opening tag in the prompt. In that case
  // the raw generation only contains the closing tag and the visible answer.
  const closingTag = /<\/(?:think|thinking|reasoning)>/iu.exec(raw);
  let answer = nativeAnswer || streamedAnswer;
  if (streamedAnswer.trim().startsWith(answer.trim())) answer = streamedAnswer;
  if (!closingTag) return answer;

  const openingTag = /<(?:think|thinking|reasoning)>/iu.exec(raw);
  const taggedRaw = openingTag && openingTag.index < closingTag.index
    ? raw
    : "<think>" + raw;
  const rawAnswer = parseReasoningContent(taggedRaw, { streaming: false }).answer.trimStart();
  return rawAnswer.startsWith(answer.trim()) ? rawAnswer : answer;
}

export function endedBeforeAnswerFinished(
  answer: string,
  reason?: AiGenerationTerminationReason,
): boolean {
  if (reason !== "eos" && reason !== "stop-sequence") return false;
  const text = answer.trimEnd();
  if (!text.trim()) return true;

  // Restrict recovery to clear unfinished structures. A short answer or an
  // answer without a final period can be a valid response.
  const fences = text.match(/^\s*```/gmu);
  if (fences && fences.length % 2 === 1) return true;
  const lastLine = text.slice(text.lastIndexOf("\n") + 1);
  return /[:,(\[]$/u.test(lastLine) ||
    /^\s*(?:[-*+]\s*|\d+[.)]\s*|#{1,6}\s*)$/u.test(lastLine) ||
    /\s(?:and|because|such as|which means|consists of)$/iu.test(lastLine);
}


export function joinResponseContinuation(answer: string, continuation: string): string {
  const joined = appendWithoutOverlap(answer, continuation);
  if (!answer || !continuation || joined !== answer + continuation) return joined;
  if (/^\s*(?:[-*+] |\d+[.)] |#{1,6} )/u.test(continuation)) {
    return `${answer.trimEnd()}\n${continuation.trimStart()}`;
  }
  if (/[a-z\d,.!?:;]$/iu.test(answer) && /^[a-z\d]/iu.test(continuation)) {
    return `${answer} ${continuation}`;
  }
  return joined;
}
