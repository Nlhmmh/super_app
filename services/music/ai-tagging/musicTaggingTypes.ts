import type { AudioTrack } from "../../../contexts/AudioPlayerContext.tsx";
import { isUnknownArtist } from "../../../utils/musicMetadata.ts";

export type TaggingConfidence = "high" | "medium" | "low" | "unknown";

export type TaggingSuggestion = {
  title: string | null;
  artist: string | null;
  album: string | null;
  confidence: {
    title: TaggingConfidence;
    artist: TaggingConfidence;
    album: TaggingConfidence;
  };
};

export type MetadataSource =
  | "user-override"
  | "embedded"
  | "artist-lookup"
  | "filename"
  | "ai-suggestion"
  | "manual"
  | "unknown";

export type TaggingRecordStatus =
  | "pending"
  | "processing"
  | "suggested"
  | "failed"
  | "applied"
  | "rejected"
  | "cancelled";

export type TaggingRecord = {
  id: string;
  trackUri: string;
  modelId: string | null;
  status: TaggingRecordStatus;
  inputFingerprint: string;
  suggestion: TaggingSuggestion | null;
  errorCode: string | null;
  createdAt: number;
  updatedAt: number;
};

export type MetadataOverride = {
  trackUri: string;
  originalTitle: string | null;
  originalArtist: string | null;
  originalAlbum: string | null;
  overrideTitle: string | null;
  overrideArtist: string | null;
  overrideAlbum: string | null;
  metadataSource: MetadataSource;
  modelId: string | null;
  inputFingerprint: string;
  createdAt: number;
  updatedAt: number;
};

export type TaggingTrackInput = Pick<
  AudioTrack,
  "uri" | "id" | "filename" | "title" | "artist" | "album" | "duration"
>;

/**
 * Bumped when prompt/output conventions change. v2: titles are stored in
 * combined `Artist - Song Title` form, so pre-v2 cached suggestions (separate
 * title/artist) must not be reused via fingerprint matching.
 */
export const TAG_PROMPT_VERSION = "v2";

const hashString = (value: string): string => {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
};

/**
 * Stable fingerprint of the metadata a suggestion was produced from.
 * A later suggestion is only reused/applied while the fingerprint matches,
 * so stale suggestions can never be applied to a renamed/moved track.
 */
export const createInputFingerprint = (
  track: TaggingTrackInput,
  modelId: string | null,
): string =>
  hashString(
    [
      TAG_PROMPT_VERSION,
      modelId ?? "",
      track.uri,
      track.filename ?? "",
      track.title ?? "",
      track.artist ?? "",
      track.album ?? "",
      typeof track.duration === "number" && Number.isFinite(track.duration)
        ? String(Math.round(track.duration))
        : "",
    ].join("\u0000"),
  );

export const cleanMetadataValue = (value: string | null | undefined) => {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
};

export const isMissingTitle = (
  track: Pick<TaggingTrackInput, "title" | "filename">,
) => {
  const title = cleanMetadataValue(track.title);
  if (!title) return true;
  const filenameTitle = cleanMetadataValue(
    (track.filename ?? "").replace(/\.[a-z0-9]{2,5}$/i, ""),
  );
  return filenameTitle !== null && title === filenameTitle && /^\d+$/.test(title);
};

export const needsArtistPrediction = (
  track: Pick<TaggingTrackInput, "artist">,
) => isUnknownArtist(track.artist);
