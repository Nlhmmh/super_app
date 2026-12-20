import {
  cleanMetadataValue,
  type TaggingConfidence,
  type TaggingSuggestion,
} from "./musicTaggingTypes.ts";

export class TaggingParseError extends Error {
  readonly code: "invalid-json" | "invalid-shape" | "empty";
  constructor(code: "invalid-json" | "invalid-shape" | "empty", message: string) {
    super(message);
    this.name = "TaggingParseError";
    this.code = code;
  }
}

const CONFIDENCE_LABELS = new Set<string>(["high", "medium", "low", "unknown"]);
const MAX_TITLE_LENGTH = 200;
const MAX_ARTIST_LENGTH = 120;
const MAX_ALBUM_LENGTH = 120;

const parseConfidence = (value: unknown): TaggingConfidence => {
  if (typeof value === "string" && CONFIDENCE_LABELS.has(value.trim().toLowerCase())) {
    return value.trim().toLowerCase() as TaggingConfidence;
  }
  return "unknown";
};

const parseField = (
  value: unknown,
  maxLength: number,
  field: string,
): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new TaggingParseError("invalid-shape", `${field} must be a string or null`);
  }
  const cleaned = cleanMetadataValue(value);
  if (!cleaned) return null;
  if (cleaned.length > maxLength) {
    throw new TaggingParseError("invalid-shape", `${field} is too long`);
  }
  return cleaned;
};

/** Extract the first balanced JSON object from model output. */
const extractJsonObject = (raw: string): string => {
  const start = raw.indexOf("{");
  if (start < 0) throw new TaggingParseError("invalid-json", "No JSON object found");
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < raw.length; index += 1) {
    const character = raw[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) return raw.slice(start, index + 1);
    }
  }
  throw new TaggingParseError("invalid-json", "Truncated JSON object");
};

/**
 * Strictly validate one tagging model response. Handles Markdown fences and
 * surrounding prose by extracting the first JSON object, then rejects any
 * unexpected shape instead of guessing. Never returns partial garbage.
 */
export const parseTaggingOutput = (rawText: string): TaggingSuggestion => {
  const raw = rawText.trim();
  if (!raw) throw new TaggingParseError("empty", "Model returned no text");
  const json = extractJsonObject(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new TaggingParseError("invalid-json", "Response was not valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new TaggingParseError("invalid-shape", "Response must be a JSON object");
  }
  const record = parsed as Record<string, unknown>;
  const allowed = new Set(["title", "artist", "album", "confidence"]);
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      throw new TaggingParseError("invalid-shape", `Unexpected property: ${key}`);
    }
  }
  for (const required of ["title", "artist", "album"]) {
    if (!(required in record)) {
      throw new TaggingParseError("invalid-shape", `Missing property: ${required}`);
    }
  }
  const confidenceRecord =
    typeof record.confidence === "object" && record.confidence !== null
      ? (record.confidence as Record<string, unknown>)
      : {};
  const suggestion: TaggingSuggestion = {
    title: parseField(record.title, MAX_TITLE_LENGTH, "title"),
    artist: parseField(record.artist, MAX_ARTIST_LENGTH, "artist"),
    album: parseField(record.album, MAX_ALBUM_LENGTH, "album"),
    confidence: {
      title: parseConfidence(confidenceRecord.title),
      artist: parseConfidence(confidenceRecord.artist),
      album: parseConfidence(confidenceRecord.album),
    },
  };
  if (!suggestion.title && !suggestion.artist && !suggestion.album) {
    throw new TaggingParseError("empty", "Model suggested no metadata");
  }
  return suggestion;
};

/**
 * Drop fields the user disabled, and never let AI replace reliable existing
 * values when preserveReliableMetadata is on (AI may only fill gaps or fix
 * values that were already messy/unknown).
 */
export const applySuggestionPolicy = (
  suggestion: TaggingSuggestion,
  existing: { title: string | null; artist: string | null; album: string | null },
  options: {
    correctTitles: boolean;
    predictArtists: boolean;
    predictAlbums: boolean;
    preserveReliableMetadata: boolean;
    reliable: { title: boolean; artist: boolean; album: boolean };
  },
): TaggingSuggestion => {
  const keepExisting = (field: "title" | "artist" | "album") =>
    options.preserveReliableMetadata && options.reliable[field] && existing[field] !== null;
  return {
    title: options.correctTitles
      ? keepExisting("title")
        ? existing.title
        : suggestion.title
      : existing.title,
    artist: options.predictArtists
      ? keepExisting("artist")
        ? existing.artist
        : suggestion.artist
      : existing.artist,
    album: options.predictAlbums
      ? keepExisting("album")
        ? existing.album
        : suggestion.album
      : existing.album,
    confidence: suggestion.confidence,
  };
};
