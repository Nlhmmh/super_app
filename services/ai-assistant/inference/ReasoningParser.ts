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

/**
 * Incrementally parses model output and separates visible answer from reasoning.
 * It tolerates tags split across chunks and incomplete/unclosed reasoning blocks.
 */
export function parseReasoningContent(raw: string): ParsedReasoning {
  let answer = "";
  let reasoning = "";
  let inReasoning = false;
  let cursor = 0;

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
      return {
        answer,
        reasoning,
        hasReasoning: reasoning.length > 0 || inReasoning,
        isReasoningOpen: inReasoning,
      };
    }

    const segment = raw.slice(cursor, next.index);
    if (inReasoning) reasoning += segment;
    else answer += segment;

    inReasoning = !next.close;
    cursor = next.index + next.tag.length;
  }

  return {
    answer,
    reasoning,
    hasReasoning: reasoning.length > 0 || inReasoning,
    isReasoningOpen: inReasoning,
  };
}

export function stripReasoningTags(raw: string): string {
  return parseReasoningContent(raw).answer;
}
