import { isUnknownArtist } from "../../../utils/musicMetadata.ts";
import {
  cleanMetadataValue,
  type TaggingSuggestion,
  type TaggingTrackInput,
} from "./musicTaggingTypes.ts";

export type FilenameCleanup = {
  /** Cleaned filename without extension or directory path. */
  cleanedName: string;
  /** Artist parsed from the filename, when a clear pattern matched. */
  artist: string | null;
  /** Title parsed from the filename, when a clear pattern matched. */
  title: string | null;
  /** True when deterministic cleanup alone is reliable enough to skip AI. */
  reliable: boolean;
  /** Junk markers that were removed (or remain), for library filtering. */
  issues: string[];
};

const EXTENSION_PATTERN = /\.[a-z0-9]{2,5}$/i;

const JUNK_PATTERNS: { issue: string; pattern: RegExp }[] = [
  { issue: "bitrate", pattern: /\b(?:128|192|256|320)\s*kbps\b/i },
  { issue: "quality", pattern: /\b(?:hq|hd|uhd|flac|320k)\b/i },
  {
    issue: "download-tag",
    pattern:
      /\b(?:www\.[\w.-]+|[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|info|biz|me|mp3|vn|mm)\b|download|free.?mp3|mp3[-\s]?download)/i,
  },
  { issue: "timestamp", pattern: /\b\d{4}[-_]\d{2}[-_]\d{2}(?:[-_]\d{2}[-_]\d{2})?\b/ },
  {
    issue: "website",
    pattern: /\b(?:youtube|youtu\.be|tiktok|facebook|instagram|soundcloud)\b/i,
  },
];

const MEDIA_SUFFIX_PATTERN =
  /\s*[\[(]?\s*(?:official(?:\s+(?:music\s+)?(?:video|mv|audio|lyrics?))?|music\s+video|lyrics?(?:\s+video)?|visualizer|premium\s+content|(?:480|720|1080|1440|2160)p|4k|mv)(?:[.!])?\s*[\])]?\s*$/i;

/** Track number alone at the start, e.g. "01 - " or "01. ". */
const TRACK_NUMBER_PATTERN = /^\s*\d{1,3}\s*(?:[-–—._]\s*)+/;

const normalizeSeparators = (value: string) =>
  value
    .replace(/_+/g, " ")
    .replace(/\s*[-–—|]{2,}\s*/g, " - ")
    .replace(/\s+/g, " ")
    .trim();

const stripJunk = (value: string): { text: string; issues: string[] } => {
  const issues: string[] = [];
  let text = value;
  for (const { issue, pattern } of JUNK_PATTERNS) {
    if (pattern.test(text)) {
      issues.push(issue);
      text = text.replace(pattern, " ");
    }
  }
  // Parenthesised/bracketed media suffixes: "(Official Music Video)" etc.
  // Only these known promo suffixes are removed; meaningful bracketed text
  // such as "(Live)", "(Acoustic)" or "(Remix)" is preserved.
  let previous = "";
  while (previous !== text) {
    previous = text;
    text = text.replace(MEDIA_SUFFIX_PATTERN, "").trim();
    if (MEDIA_SUFFIX_PATTERN.test(text)) issues.push("media-suffix");
  }
  // Any residual known promo token left outside brackets (e.g.
  // "Title (Official Music Video) - Mp3Baag" style leftovers are handled by
  // the caller splitting on separators; here just collapse whitespace).
  return { text: text.replace(/\s+/g, " ").trim(), issues };
};

const splitArtistTitle = (
  value: string,
): { artist: string | null; title: string | null; split: boolean } => {
  // Find the first top-level " - " separator (outside brackets).
  let depth = 0;
  for (let index = 1; index < value.length - 1; index += 1) {
    const character = value[index];
    if (character === "(" || character === "[") depth += 1;
    else if (character === ")" || character === "]") depth = Math.max(0, depth - 1);
    else if (
      depth === 0 &&
      (character === "-" || character === "–" || character === "—") &&
      value[index - 1].trim() === "" &&
      value[index + 1].trim() === ""
    ) {
      const left = cleanMetadataValue(value.slice(0, index));
      const right = cleanMetadataValue(value.slice(index + 1));
      if (left && right) {
        return { artist: left, title: right, split: true };
      }
      return { artist: null, title: null, split: false };
    }
  }
  return { artist: null, title: null, split: false };
};

export const getFilenameWithoutPath = (track: TaggingTrackInput): string => {
  const source =
    track.filename ??
    track.uri.split(/[/?#]/).filter(Boolean).pop() ??
    track.uri;
  try {
    return decodeURIComponent(source);
  } catch {
    return source;
  }
};

/**
 * Deterministic, language-preserving cleanup of a filename.
 * Handles `Artist - Title`, `01 - Artist - Title`, `Title - Artist` is left
 * for the caller/AI because direction is ambiguous without other evidence,
 * `Artist_Title_128kbps`, and media-suffix promo text.
 */
export const normalizeFilename = (filename: string): FilenameCleanup => {
  const withoutExtension = filename.replace(EXTENSION_PATTERN, "");
  const issues: string[] = [];
  if (withoutExtension !== filename) issues.push("extension");

  let text = normalizeSeparators(withoutExtension);
  if (/_/.test(withoutExtension)) issues.push("underscores");

  const withoutTrackNumber = text.replace(TRACK_NUMBER_PATTERN, "");
  if (withoutTrackNumber !== text) {
    issues.push("track-number");
    text = withoutTrackNumber;
  }

  const { text: withoutJunk, issues: junkIssues } = stripJunk(text);
  issues.push(...junkIssues);
  text = withoutJunk
    .replace(/^[\s._\-–—]+|[\s._\-–—]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const { artist, title, split } = splitArtistTitle(text);
  const reliable =
    split &&
    artist !== null &&
    title !== null &&
    !isUnknownArtist(artist) &&
    !/^\d+$/.test(title);

  return {
    cleanedName: text,
    artist,
    title: split ? title : cleanMetadataValue(text),
    reliable,
    issues: [...new Set(issues)],
  };
};

const artistKey = (value: string) =>
  value.trim().toLocaleLowerCase().replace(/\s+/g, " ");

/**
 * Canonical filename order is `Artist - Song Title`.
 * A bare `X - Y` filename is ambiguous, so the left side is assumed to be
 * the artist — unless a locally known artist matches the right side (and
 * not the left), in which case the filename is `Song Title - Artist` and
 * the two halves are swapped into canonical order.
 */
export const applyKnownArtistOrder = (
  cleanup: FilenameCleanup,
  knownArtists?: readonly string[],
): FilenameCleanup => {
  if (!knownArtists?.length || !cleanup.artist || !cleanup.title) return cleanup;
  const known = new Set(knownArtists.map(artistKey));
  if (known.has(artistKey(cleanup.artist))) return cleanup;
  if (!known.has(artistKey(cleanup.title))) return cleanup;
  return { ...cleanup, artist: cleanup.title, title: cleanup.artist };
};

/** Canonical combined display/suggestion form: `Artist - Song Title`. */
export const formatArtistTitle = (
  artist: string | null | undefined,
  title: string | null | undefined,
): string | null => combineArtistTitle(artist, title);

/**
 * Title value in canonical `Artist - Song Title` form. Idempotent: a title
 * that already starts with the artist (any common separator) is normalized
 * to `Artist - Title` instead of doubling the prefix.
 */
export const combineArtistTitle = (
  artist: string | null | undefined,
  title: string | null | undefined,
): string | null => {
  const cleanArtist = cleanMetadataValue(artist);
  const cleanTitle = cleanMetadataValue(title);
  if (!cleanTitle) return cleanArtist;
  if (!cleanArtist) return cleanTitle;
  const prefixPattern = new RegExp(
    `^${cleanArtist.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[-–—_]\\s*`,
    "i",
  );
  const withoutPrefix = cleanTitle.replace(prefixPattern, "").trim();
  return `${cleanArtist} - ${withoutPrefix || cleanTitle}`;
};

export type TrackMetadataIssues = {
  unknownArtist: boolean;
  missingTitle: boolean;
  messyFilename: boolean;
  cleanup: FilenameCleanup;
};

/** Classify whether a track looks like it needs metadata correction. */
export const analyzeTrackMetadata = (
  track: TaggingTrackInput,
  knownArtists?: readonly string[],
): TrackMetadataIssues => {
  const filename = getFilenameWithoutPath(track);
  const cleanup = applyKnownArtistOrder(
    normalizeFilename(filename),
    knownArtists,
  );
  const title = cleanMetadataValue(track.title);
  // In this library `title` is filename-derived, so a title equal to the
  // filename base is normal; only empty/numeric titles count as missing.
  const missingTitle = !title || /^\d+$/.test(title);
  const messyFilename =
    !cleanup.reliable &&
    cleanup.issues.some((issue) =>
      [
        "bitrate",
        "quality",
        "download-tag",
        "website",
        "timestamp",
        "media-suffix",
      ].includes(issue),
    );
  return {
    unknownArtist: isUnknownArtist(track.artist),
    missingTitle,
    messyFilename,
    cleanup,
  };
};

/**
 * Which existing values count as reliable metadata that AI/cleanup must not
 * replace. In this library `track.title` is filename-derived, so a title is
 * only reliable when it already exactly equals the cleaned parsed title;
 * otherwise the raw filename (e.g. "Artist - Title") would win over the
 * cleaned suggestion and nothing would appear to change.
 */
export const getReliableExistingMetadata = (
  track: TaggingTrackInput,
  cleanup: FilenameCleanup,
) => {
  const title = cleanMetadataValue(track.title);
  return {
    title: Boolean(
      title &&
        cleanup.title &&
        (title === cleanup.title ||
          title === combineArtistTitle(cleanup.artist, cleanup.title)),
    ),
    artist: !isUnknownArtist(track.artist),
    album: Boolean(cleanMetadataValue(track.album)),
  };
};

export const trackNeedsCorrection = (track: TaggingTrackInput): boolean => {
  const issues = analyzeTrackMetadata(track);
  return issues.unknownArtist || issues.missingTitle || issues.messyFilename;
};

/**
 * Rule-based suggestion used when deterministic cleanup is reliable, or as
 * the parts of a suggestion AI does not need to improve.
 */
export const deterministicSuggestion = (
  track: TaggingTrackInput,
  knownArtists?: readonly string[],
): TaggingSuggestion | null => {
  const cleanup = applyKnownArtistOrder(
    normalizeFilename(getFilenameWithoutPath(track)),
    knownArtists,
  );
  if (!cleanup.title) return null;
  return {
    // Title carries the artist in canonical `Artist - Song Title` form.
    title: combineArtistTitle(cleanup.artist, cleanup.title),
    artist: cleanup.artist,
    album: cleanMetadataValue(track.album),
    confidence: {
      title: cleanup.reliable ? "high" : "medium",
      artist: cleanup.artist ? "high" : "unknown",
      album: track.album ? "medium" : "unknown",
    },
  };
};
