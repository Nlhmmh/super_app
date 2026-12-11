export type ReasoningSegment = {
  kind: "text" | "reasoning";
  content: string;
};

export type ParsedReasoning = {
  answer: string;
  reasoning: string;
  hasReasoning: boolean;
  isReasoningOpen: boolean;
};

type ReasoningTag = {
  open: string;
  close: string;
};

const REASONING_TAGS: ReasoningTag[] = [
  { open: "<think>", close: "</think>" },
  { open: "<thinking>", close: "</thinking>" },
  { open: "<reasoning>", close: "</reasoning>" },
];

const PLAIN_REASONING_HEADERS = [
  "thinking process",
  "thought process",
  "reasoning process",
];
const PLAIN_ANSWER_HEADERS = ["final answer", "answer"];

function findNextTag(
  source: string,
  fromIndex: number,
): { index: number; tag: string; close: boolean } | null {
  let found: { index: number; tag: string; close: boolean } | null = null;
  for (const pair of REASONING_TAGS) {
    for (const [tag, close] of [
      [pair.open, false],
      [pair.close, true],
    ] as const) {
      const index = source.toLowerCase().indexOf(tag, fromIndex);
      if (index === -1) continue;
      if (!found || index < found.index) {
        found = { index, tag, close };
      }
    }
  }
  return found;
}

function getPartialTagLength(source: string): number {
  const lower = source.toLowerCase();
  const tags = REASONING_TAGS.flatMap((pair) => [pair.open, pair.close]);
  let max = 0;
  for (const tag of tags) {
    const maxLen = Math.min(tag.length - 1, lower.length);
    for (let len = maxLen; len > 0; len -= 1) {
      if (lower.endsWith(tag.slice(0, len))) {
        max = Math.max(max, len);
        break;
      }
    }
  }
  return max;
}

function getPartialPlainHeaderLength(source: string): number {
  const prefix = source.match(/^\s*(?:\*\*)?/u)?.[0] ?? "";
  const candidate = source.slice(prefix.length).toLowerCase();
  if (!candidate) return 0;
  const isPartialHeader = PLAIN_REASONING_HEADERS.some((header) =>
    header.startsWith(candidate),
  );
  return isPartialHeader ? source.length : 0;
}

function isPartialAnswerHeader(source: string): boolean {
  const candidate = source.replace(/^\s*(?:\*\*)?/u, "").toLowerCase();
  return PLAIN_ANSWER_HEADERS.some(
    (header) => candidate.length > 0 && header.startsWith(candidate),
  );
}

function parsePlainTextReasoning(
  source: string,
): ParsedReasoning | null {
  const header = /^\s*(?:\*\*)?(thinking process|thought process|reasoning process)\s*:\s*(?:\*\*)?/iu.exec(
    source,
  );
  if (!header) {
    if (getPartialPlainHeaderLength(source) > 0) {
      return {
        answer: "",
        reasoning: "",
        hasReasoning: true,
        isReasoningOpen: true,
      };
    }
    return null;
  }

  const body = source.slice(header[0].length);
  const answerHeader =
    /(?:^|\n)[ \t]*(?:\*\*)?(?:final answer|answer)\s*:\s*(?:\*\*)?[ \t]*/iu.exec(
      body,
    );
  if (answerHeader) {
    return {
      answer: body.slice(answerHeader.index + answerHeader[0].length).trimStart(),
      reasoning: body.slice(0, answerHeader.index).trim(),
      hasReasoning: true,
      isReasoningOpen: false,
    };
  }

  const lastLineStart = body.lastIndexOf("\n") + 1;
  const lastLine = body.slice(lastLineStart);
  const reasoningEnd = isPartialAnswerHeader(lastLine)
    ? lastLineStart
    : body.length;
  return {
    answer: "",
    reasoning: body.slice(0, reasoningEnd).trim(),
    hasReasoning: true,
    isReasoningOpen: true,
  };
}

/**
 * Incrementally parses model output and separates visible answer from reasoning.
 * It tolerates tags split across chunks and common explicitly labeled reasoning
 * sections emitted by GGUF models that do not use special reasoning tokens.
 */
export function parseReasoningContent(raw: string): ParsedReasoning {
  let answer = "";
  let reasoning = "";
  let inReasoning = false;
  let cursor = 0;
  let parsed: ParsedReasoning | null = null;

  while (cursor < raw.length) {
    const next = findNextTag(raw, cursor);
    if (!next) {
      const remainder = raw.slice(cursor);
      const partialLen = getPartialTagLength(remainder);
      const stable = partialLen > 0
        ? remainder.slice(0, remainder.length - partialLen)
        : remainder;
      if (inReasoning) reasoning += stable;
      else answer += stable;
      parsed = {
        answer,
        reasoning,
        hasReasoning: reasoning.length > 0 || inReasoning,
        isReasoningOpen: inReasoning,
      };
      break;
    }

    const segment = raw.slice(cursor, next.index);
    if (inReasoning) reasoning += segment;
    else answer += segment;

    inReasoning = !next.close;
    cursor = next.index + next.tag.length;
  }

  parsed ??= {
    answer,
    reasoning,
    hasReasoning: reasoning.length > 0 || inReasoning,
    isReasoningOpen: inReasoning,
  };

  const plainTextReasoning = parsePlainTextReasoning(parsed.answer);
  if (!plainTextReasoning) return parsed;
  const combinedReasoning = [parsed.reasoning, plainTextReasoning.reasoning]
    .filter(Boolean)
    .join("\n");
  return {
    ...plainTextReasoning,
    reasoning: combinedReasoning,
    hasReasoning: parsed.hasReasoning || plainTextReasoning.hasReasoning,
    isReasoningOpen: parsed.isReasoningOpen || plainTextReasoning.isReasoningOpen,
  };
}

export function stripReasoningTags(raw: string): string {
  return parseReasoningContent(raw).answer;
}
