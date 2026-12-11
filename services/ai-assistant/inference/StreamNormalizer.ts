export type RawGenerationChunk = {
  token?: string;
  content?: string;
};

/**
 * Normalizes model streaming chunks into the current full response text.
 *
 * Some runtimes emit incremental deltas, others emit cumulative snapshots.
 * We only treat a chunk as cumulative when it is clearly the full text so far.
 */
export function normalizeStreamText(
  previous: string,
  chunk: RawGenerationChunk | string,
): string {
  const next = typeof chunk === "string" ? chunk : pickChunkText(chunk);
  if (!next) return previous;
  if (next === previous) return previous;

  // Cumulative snapshot: the runtime sent the full response so far.
  if (next.startsWith(previous)) return next;

  // Duplicate/stale cumulative snapshot.
  if (previous.startsWith(next)) return previous;

  // Incremental delta.
  return previous + next;
}

export function appendWithoutOverlap(
  existing: string,
  continuation: string,
): string {
  if (!existing || !continuation) return existing + continuation;
  if (continuation.startsWith(existing)) return continuation;
  if (existing.endsWith(continuation)) return existing;
  const maxOverlap = Math.min(1024, existing.length, continuation.length);
  for (let length = maxOverlap; length > 0; length -= 1) {
    if (existing.endsWith(continuation.slice(0, length))) {
      return existing + continuation.slice(length);
    }
  }
  return existing + continuation;
}

function pickChunkText(chunk: RawGenerationChunk): string {
  const token = chunk.token ?? "";
  const content = chunk.content ?? "";

  if (!token && !content) return "";
  if (!token) return content;
  if (!content) return token;
  if (content === token) return token;

  // Prefer the smaller delta-like payload when both are present.
  // If one is clearly cumulative and the other is not, caller-side normalization
  // will still resolve it on the next comparison.
  if (content.startsWith(token)) return token;
  if (token.startsWith(content)) return content;
  return token;
}
