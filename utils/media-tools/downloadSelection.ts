// Pure selection logic for the Video Downloader. Given the formats yt-dlp
// reported for the active media type, it resolves the quality tile, the
// advanced filters and the concrete underlying format ID, plus size and
// output-container estimates. No React imports.

import {
  EMPTY_FILTERS,
  UNKNOWN_GROUP_KEY,
  filterFormatsByAdvanced,
  getAdvancedOptions,
  getFormatCodecLabel,
  getFormatPreferenceScore,
  groupFormats,
  hasAudioStream,
  hasVideoStream,
  pickBestFormat,
  reconcileFilters,
  type AdvancedFilters,
  type AdvancedOptions,
  type DownloadFormatLike,
  type MediaKind,
  type QualityGroup,
} from "./formatGroups.ts";
import { sanitizeMediaFilename } from "./filenameSanitizer.ts";

/** Per-media-type user choices. null means Auto. */
export type TypeSelection = {
  groupKey: string | null;
  filters: AdvancedFilters;
  /** Explicit format variant chosen from the variant sheet; null = Auto. */
  variantId: string | null;
};

export const EMPTY_SELECTION: TypeSelection = {
  groupKey: null,
  filters: EMPTY_FILTERS,
  variantId: null,
};

export type ResolvedSelection<T extends DownloadFormatLike> = {
  groups: QualityGroup<T>[];
  activeGroup: QualityGroup<T> | null;
  /** Filters after dropping any that no longer match the active group. */
  filters: AdvancedFilters;
  /** Group formats that satisfy the filters. */
  candidates: T[];
  selected: T | null;
  /** True when the user picked a variant explicitly (not Auto). */
  explicitVariant: boolean;
  options: AdvancedOptions;
};

// Existing default-quality preference (see getRecommendedYoutubeFormat):
// the best tile at or below 720p video / 128 kbps audio, otherwise the
// lowest available one.
const DEFAULT_VIDEO_HEIGHT = 720;
const DEFAULT_AUDIO_KBPS = 128;

export const getDefaultGroup = <T extends DownloadFormatLike>(
  groups: readonly QualityGroup<T>[],
  mediaType: MediaKind,
): QualityGroup<T> | null => {
  const known = groups.filter((group) => group.value !== null);
  if (known.length === 0) return groups[0] ?? null;
  const limit =
    mediaType === "video" ? DEFAULT_VIDEO_HEIGHT : DEFAULT_AUDIO_KBPS;
  // Groups are sorted best-first, so the first one within the limit is the
  // highest allowed quality.
  return (
    known.find((group) => (group.value ?? Infinity) <= limit) ??
    known[known.length - 1]
  );
};

export const resolveSelection = <T extends DownloadFormatLike>(
  groups: QualityGroup<T>[],
  mediaType: MediaKind,
  selection: TypeSelection,
): ResolvedSelection<T> => {
  const activeGroup =
    groups.find((group) => group.key === selection.groupKey) ??
    getDefaultGroup(groups, mediaType);
  if (!activeGroup) {
    return {
      groups,
      activeGroup: null,
      filters: EMPTY_FILTERS,
      candidates: [],
      selected: null,
      explicitVariant: false,
      options: { containers: [], fps: [], codecs: [] },
    };
  }
  const filters = reconcileFilters(
    activeGroup.formats,
    selection.filters,
    mediaType,
  );
  const candidates = filterFormatsByAdvanced(
    activeGroup.formats,
    filters,
    mediaType,
  );
  const explicit = selection.variantId
    ? activeGroup.formats.find(
        (format) => format.formatId === selection.variantId,
      )
    : undefined;
  return {
    groups,
    activeGroup,
    filters,
    candidates,
    selected: explicit ?? pickBestFormat(candidates, mediaType),
    explicitVariant: explicit !== undefined,
    options: getAdvancedOptions(activeGroup.formats, filters, mediaType),
  };
};

export const buildQualityGroups = <T extends DownloadFormatLike>(
  formats: readonly T[],
  mediaType: MediaKind,
): QualityGroup<T>[] => groupFormats(formats, mediaType);

/** True when the video stream has no audio and yt-dlp must merge one in. */
export const needsAudioMerge = (format: DownloadFormatLike): boolean =>
  hasVideoStream(format) && !hasAudioStream(format);

/**
 * Companion audio yt-dlp's `bestaudio` is expected to merge: the audio-only
 * format with the highest bitrate. Used only for size estimation.
 */
export const pickCompanionAudio = <T extends DownloadFormatLike>(
  formats: readonly T[],
): T | null => {
  let best: T | null = null;
  for (const format of formats) {
    if (!hasAudioStream(format) || hasVideoStream(format)) continue;
    if (best === null) {
      best = format;
      continue;
    }
    const bitrate = (format.audioBitrate ?? 0) - (best.audioBitrate ?? 0);
    if (
      bitrate > 0 ||
      (bitrate === 0 &&
        getFormatPreferenceScore(format, "audio") >
          getFormatPreferenceScore(best, "audio"))
    ) {
      best = format;
    }
  }
  return best;
};

export type SizeEstimate = {
  /** null means unavailable; never 0 as a placeholder. */
  bytes: number | null;
  /** True when the estimate adds a separate audio stream. */
  includesMergedAudio: boolean;
};

/**
 * Estimated download size. For video-only formats the companion audio size
 * is added when BOTH sizes are known; a partial sum would understate the
 * file, so it reports unavailable instead. Sizes from yt-dlp are estimates.
 */
export const estimateDownloadSize = (
  selected: DownloadFormatLike | null,
  allFormats: readonly DownloadFormatLike[],
): SizeEstimate => {
  if (!selected || selected.sizeBytes === null || selected.sizeBytes <= 0) {
    return { bytes: null, includesMergedAudio: false };
  }
  if (!needsAudioMerge(selected)) {
    return { bytes: selected.sizeBytes, includesMergedAudio: false };
  }
  const audio = pickCompanionAudio(allFormats);
  if (!audio || audio.sizeBytes === null || audio.sizeBytes <= 0) {
    return { bytes: null, includesMergedAudio: true };
  }
  return {
    bytes: selected.sizeBytes + audio.sizeBytes,
    includesMergedAudio: true,
  };
};

/**
 * Extension of the file the engine will actually write. Merged video+audio
 * is always remuxed to MKV; muxed video and audio-only keep the stream's
 * container. Returns null when unknown (never guessed).
 */
export const getOutputExtension = (
  format: DownloadFormatLike | null,
): string | null => {
  if (!format) return null;
  if (needsAudioMerge(format)) return "mkv";
  return format.ext ? format.ext.toLowerCase() : null;
};

export type DownloadSummary = {
  /** "720p" / "129 kbps"; null when the quality is unknown. */
  quality: string | null;
  extension: string | null;
  fps: number | null;
  codec: string | null;
  sizeBytes: number | null;
  includesMergedAudio: boolean;
};

export const buildDownloadSummary = (
  selected: DownloadFormatLike | null,
  mediaType: MediaKind,
  allFormats: readonly DownloadFormatLike[],
): DownloadSummary | null => {
  if (!selected) return null;
  const estimate = estimateDownloadSize(selected, allFormats);
  let quality: string | null = null;
  if (mediaType === "video") {
    quality = selected.height ? `${selected.height}p` : null;
  } else if (selected.audioBitrate && selected.audioBitrate > 0) {
    quality = `${Math.round(selected.audioBitrate)} kbps`;
  }
  return {
    quality,
    extension: getOutputExtension(selected),
    fps:
      mediaType === "video" && selected.fps && selected.fps > 0
        ? Math.round(selected.fps)
        : null,
    codec: getFormatCodecLabel(selected, mediaType),
    sizeBytes: estimate.bytes,
    includesMergedAudio: estimate.includesMergedAudio,
  };
};

export type YoutubeEnqueueRequest = {
  url: string;
  formatId: string;
  title: string;
  mediaType: MediaKind;
};

/**
 * Builds the enqueue payload from the analysis that produced the selected
 * format. The URL comes from the analyzed result, never from the (possibly
 * edited) input field, so a stale input can't download the wrong media.
 */
export const buildYoutubeEnqueueRequest = (input: {
  analyzedUrl: string;
  info: { webpageUrl: string; title: string | null; id: string };
  selected: DownloadFormatLike;
  mediaType: MediaKind;
  customName: string | null;
}): YoutubeEnqueueRequest => ({
  url: input.info.webpageUrl || input.analyzedUrl,
  formatId: input.selected.formatId,
  title: sanitizeMediaFilename(
    input.customName?.trim() || input.info.title || input.info.id,
    input.info.id,
  ),
  mediaType: input.mediaType,
});

/**
 * Monotonic request guard: only the latest issued request may publish its
 * result. Invalidating (URL edited, cleared, unmounted) rejects every
 * in-flight request.
 */
export const createRequestGuard = () => {
  let latest = 0;
  return {
    next: (): number => ++latest,
    isCurrent: (id: number): boolean => id === latest,
    invalidate: (): void => {
      latest += 1;
    },
  };
};

export { UNKNOWN_GROUP_KEY };
