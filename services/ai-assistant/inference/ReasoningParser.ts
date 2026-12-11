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

function createSectionHeader(labels: readonly string[]): RegExp {
  const label = "(?:" + labels.join("|") + ")";
  return new RegExp(
    "^[ \\t]*(?:#{1,6}[ \\t]+)?(?:\\*\\*|__)?" + label +
      "(?:[ \\t]*:[ \\t]*(?:\\*\\*|__)?|(?:\\*\\*|__)?[ \\t]*:|(?:\\*\\*|__)?[ \\t]*(?:#+[ \\t]*)?(?=\\r?$))[ \\t]*",
    "imu",
  );
}

const REASONING_HEADER = createSectionHeader(PLAIN_REASONING_HEADERS);
const ANSWER_HEADER = createSectionHeader(PLAIN_ANSWER_HEADERS);

export function hasPlainTextReasoningHeader(source: string): boolean {
  return REASONING_HEADER.exec(source.trimStart())?.index === 0;
}

function isPartialHeader(source: string, labels: readonly string[]): boolean {
  const candidate = source
    .replace(/^\s*(?:#{1,6}[ \t]*)?(?:\*{1,2}|_{1,2})?/u, "")
    .toLowerCase();
  return labels.some((label) => candidate.length > 0 && label.startsWith(candidate));
}

function parsePlainTextReasoning(
  source: string,
  streaming: boolean,
): ParsedReasoning | null {
  const trimmed = source.trimStart();
  const header = REASONING_HEADER.exec(trimmed);
  if (header?.index !== 0) {
    if (streaming && isPartialHeader(trimmed, PLAIN_REASONING_HEADERS)) {
      return {
        answer: "",
        reasoning: "",
        hasReasoning: true,
        isReasoningOpen: true,
      };
    }
    return null;
  }

  const body = trimmed.slice(header[0].length);
  let offset = 0;
  let fence: string | undefined;
  for (const line of body.split("\n")) {
    const marker = /^[ \t]*(\x60{3,}|~{3,})/u.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = undefined;
    } else if (!fence) {
      const answerHeader = ANSWER_HEADER.exec(line);
      if (answerHeader) {
        return {
          answer: body.slice(offset + answerHeader[0].length).trimStart(),
          reasoning: body.slice(0, offset).trim(),
          hasReasoning: true,
          isReasoningOpen: false,
        };
      }
    }
    offset += line.length + 1;
  }

  const lastLineStart = body.lastIndexOf("\n") + 1;
  const lastLine = body.slice(lastLineStart);
  const reasoningEnd = streaming && !fence && isPartialHeader(lastLine, PLAIN_ANSWER_HEADERS)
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
export function parseReasoningContent(
  raw: string,
  { streaming = true }: { streaming?: boolean } = {},
): ParsedReasoning {
  let answer = "";
  let reasoning = "";
  let inReasoning = false;
  let cursor = 0;
  let hasTags = false;
  let parsed: ParsedReasoning | null = null;

  while (cursor < raw.length) {
    const next = findNextTag(raw, cursor);
    if (!next) {
      const remainder = raw.slice(cursor);
      const partialLen = streaming ? getPartialTagLength(remainder) : 0;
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

    hasTags = true;
    inReasoning = !next.close;
    cursor = next.index + next.tag.length;
  }

  parsed ??= {
    answer,
    reasoning,
    hasReasoning: reasoning.length > 0 || inReasoning,
    isReasoningOpen: inReasoning,
  };

  return hasTags ? parsed : parsePlainTextReasoning(parsed.answer, streaming) ?? parsed;
}

export function stripReasoningTags(raw: string): string {
  return parseReasoningContent(raw, { streaming: false }).answer;
}
