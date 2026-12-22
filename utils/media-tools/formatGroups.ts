// Pure presentation helpers for the Video Downloader: grouping formats into
// quality buckets, human-readable codec names and deterministic Auto format
// scoring. No React Native imports so they can be unit-tested in Node.
//
// Formats are grouped for PRESENTATION only: every group keeps the original
// format objects (with their stable formatId), so no underlying variant is
// ever dropped or rewritten.

export type DownloadFormatLike = {
  formatId: string;
  ext: string | null;
  height: number | null;
  fps: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  audioBitrate: number | null;
  sizeBytes: number | null;
  note: string | null;
};

export type MediaKind = "video" | "audio";

export type QualityGroup<T extends DownloadFormatLike = DownloadFormatLike> = {
  /** Stable key: "<height>", "<bitrate>-<codec>" or "unknown". */
  key: string;
  /** Resolution height (video) or rounded kbps (audio); null when unknown. */
  value: number | null;
  /** Main label, e.g. "1080p" or "129 kbps"; null means unknown quality. */
  primary: string | null;
  /** Friendly secondary label, e.g. "Full HD" or "AAC-LC"; null if unknown. */
  secondary: string | null;
  formats: T[];
};

const RESOLUTION_LABELS: Record<number, string> = {
  4320: "8K",
  2160: "4K",
  1440: "QHD",
  1080: "Full HD",
  720: "HD",
  480: "SD",
  360: "360p",
  240: "240p",
  144: "144p",
};

export const UNKNOWN_GROUP_KEY = "unknown";

export const getResolutionLabel = (height: number): string | null =>
  RESOLUTION_LABELS[height] ?? null;

/** Maps raw yt-dlp codec identifiers to readable names; unknown stays null. */
export const getFriendlyCodecName = (codec: string | null): string | null => {
  if (!codec) return null;
  const value = codec.trim().toLowerCase();
  if (!value || value === "none") return null;
  if (value.startsWith("avc") || value === "h264" || value === "h.264") {
    return "H.264";
  }
  if (value.startsWith("vp09") || value.startsWith("vp9")) return "VP9";
  if (value.startsWith("av01") || value === "av1") return "AV1";
  if (
    value.startsWith("hev") ||
    value.startsWith("hvc") ||
    value === "hevc" ||
    value === "h265"
  ) {
    return "HEVC";
  }
  if (value === "mp4a.40.2" || value === "aac") return "AAC-LC";
  if (value === "mp4a.40.5") return "HE-AAC";
  if (value.startsWith("mp4a")) return "AAC";
  if (value.startsWith("opus")) return "Opus";
  if (value.startsWith("vorbis")) return "Vorbis";
  if (value.startsWith("mp3")) return "MP3";
  if (value.startsWith("flac")) return "FLAC";
  return null;
};

export const hasVideoStream = (format: DownloadFormatLike): boolean =>
  format.videoCodec !== null && format.videoCodec !== "none";

export const hasAudioStream = (format: DownloadFormatLike): boolean =>
  format.audioCodec !== null && format.audioCodec !== "none";

const extPreference = (ext: string | null): number => {
  switch ((ext ?? "").toLowerCase()) {
    case "mp4":
    case "m4a":
      return 6;
    case "webm":
    case "opus":
      return 3;
    case "mp3":
      return 2;
    default:
      return 1;
  }
};

/**
 * Deterministic compatibility score. Video prefers MP4 + H.264 with muxed
 * audio (no merge); audio prefers AAC/M4A. It only ranks formats the engine
 * already reported as available, and never assumes MP4 means H.264.
 */
export const getFormatPreferenceScore = (
  format: DownloadFormatLike,
  mediaType: MediaKind,
): number => {
  let score = extPreference(format.ext) * 10;
  if (mediaType === "video") {
    const videoCodec = getFriendlyCodecName(format.videoCodec);
    // Codec compatibility outweighs the container: video-only streams are
    // remuxed to MKV anyway, so a WebM H.264 stream beats an MP4 AV1 one.
    if (videoCodec === "H.264") score += 50;
    else if (videoCodec === "VP9") score += 20;
    else if (videoCodec === "AV1") score += 12;
    else if (videoCodec === "HEVC") score += 6;
    if (hasAudioStream(format)) score += 15;
  } else {
    const audioCodec = getFriendlyCodecName(format.audioCodec);
    if (audioCodec === "AAC-LC" || audioCodec === "AAC") score += 30;
    else if (audioCodec === "HE-AAC") score += 25;
    else if (audioCodec === "Opus") score += 18;
    else if (audioCodec === "MP3") score += 8;
  }
  if (format.sizeBytes !== null && format.sizeBytes > 0) score += 1;
  return score;
};

/**
 * Best compatible format of a set: highest preference score, then the
 * larger file, then the stable format ID so the result never depends on
 * input order.
 */
export const pickBestFormat = <T extends DownloadFormatLike>(
  formats: readonly T[],
  mediaType: MediaKind,
): T | null => {
  let best: T | null = null;
  for (const format of formats) {
    if (best === null || compareFormats(format, best, mediaType) < 0) {
      best = format;
    }
  }
  return best;
};

const compareFormats = (
  a: DownloadFormatLike,
  b: DownloadFormatLike,
  mediaType: MediaKind,
): number => {
  const score =
    getFormatPreferenceScore(b, mediaType) -
    getFormatPreferenceScore(a, mediaType);
  if (score !== 0) return score;
  const size = (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0);
  if (size !== 0) return size;
  return a.formatId.localeCompare(b.formatId);
};

/** Formats ordered best-first by the same ranking Auto selection uses. */
export const sortFormatsByPreference = <T extends DownloadFormatLike>(
  formats: readonly T[],
  mediaType: MediaKind,
): T[] => [...formats].sort((a, b) => compareFormats(a, b, mediaType));

/** One tile per resolution actually present; height-less formats go last. */
export const groupVideoFormats = <T extends DownloadFormatLike>(
  formats: readonly T[],
): QualityGroup<T>[] => {
  const groups = new Map<number, T[]>();
  const unknown: T[] = [];
  for (const format of formats) {
    const height = format.height;
    if (height === null || !Number.isFinite(height) || height <= 0) {
      unknown.push(format);
      continue;
    }
    const list = groups.get(height);
    if (list) list.push(format);
    else groups.set(height, [format]);
  }
  const grouped: QualityGroup<T>[] = [...groups.entries()]
    .sort(([a], [b]) => b - a)
    .map(([height, list]) => ({
      key: String(height),
      value: height,
      primary: `${height}p`,
      secondary: getResolutionLabel(height),
      formats: list,
    }));
  if (unknown.length > 0) {
    grouped.push({
      key: UNKNOWN_GROUP_KEY,
      value: null,
      primary: null,
      secondary: null,
      formats: unknown,
    });
  }
  return grouped;
};

/**
 * One tile per rounded bitrate + codec, so e.g. 129 kbps AAC and 129 kbps
 * Opus stay separate. Formats without a bitrate share a final unknown tile.
 */
export const groupAudioFormats = <T extends DownloadFormatLike>(
  formats: readonly T[],
): QualityGroup<T>[] => {
  const groups = new Map<string, QualityGroup<T>>();
  const unknown: T[] = [];
  for (const format of formats) {
    const bitrate = format.audioBitrate;
    if (bitrate === null || !Number.isFinite(bitrate) || bitrate <= 0) {
      unknown.push(format);
      continue;
    }
    const rounded = Math.round(bitrate);
    const codec =
      getFriendlyCodecName(format.audioCodec) ??
      (format.ext ? format.ext.toUpperCase() : null);
    const key = `${rounded}-${codec ?? ""}`;
    const existing = groups.get(key);
    if (existing) existing.formats.push(format);
    else {
      groups.set(key, {
        key,
        value: rounded,
        primary: `${rounded} kbps`,
        secondary: codec,
        formats: [format],
      });
    }
  }
  const grouped = [...groups.values()].sort((a, b) => {
    const bitrate = (b.value ?? 0) - (a.value ?? 0);
    if (bitrate !== 0) return bitrate;
    const best = (group: QualityGroup<T>) => {
      const format = pickBestFormat(group.formats, "audio");
      return format ? getFormatPreferenceScore(format, "audio") : 0;
    };
    const score = best(b) - best(a);
    return score !== 0 ? score : a.key.localeCompare(b.key);
  });
  if (unknown.length > 0) {
    grouped.push({
      key: UNKNOWN_GROUP_KEY,
      value: null,
      primary: null,
      secondary: null,
      formats: unknown,
    });
  }
  return grouped;
};

export const groupFormats = <T extends DownloadFormatLike>(
  formats: readonly T[],
  mediaType: MediaKind,
): QualityGroup<T>[] =>
  mediaType === "video"
    ? groupVideoFormats(formats)
    : groupAudioFormats(formats);

export type AdvancedFilters = {
  container: string | null;
  fps: number | null;
  codec: string | null;
};

export const EMPTY_FILTERS: AdvancedFilters = {
  container: null,
  fps: null,
  codec: null,
};

export const getFormatCodecLabel = (
  format: DownloadFormatLike,
  mediaType: MediaKind,
): string | null =>
  mediaType === "video"
    ? getFriendlyCodecName(format.videoCodec)
    : getFriendlyCodecName(format.audioCodec);

/** Applies advanced filters; each null filter means Auto (no restriction). */
export const filterFormatsByAdvanced = <T extends DownloadFormatLike>(
  formats: readonly T[],
  filters: AdvancedFilters,
  mediaType: MediaKind,
): T[] =>
  formats.filter((format) => {
    if (
      filters.container &&
      (format.ext ?? "").toLowerCase() !== filters.container
    ) {
      return false;
    }
    if (
      filters.fps &&
      (format.fps === null || Math.round(format.fps) !== filters.fps)
    ) {
      return false;
    }
    if (
      filters.codec &&
      getFormatCodecLabel(format, mediaType) !== filters.codec
    ) {
      return false;
    }
    return true;
  });

export type AdvancedOptions = {
  containers: string[];
  fps: number[];
  codecs: string[];
};

/**
 * Options for each advanced control, derived only from formats that remain
 * valid when the OTHER two filters are applied. A control therefore never
 * offers a value that would produce an empty (invalid) combination.
 */
export const getAdvancedOptions = (
  formats: readonly DownloadFormatLike[],
  filters: AdvancedFilters,
  mediaType: MediaKind,
): AdvancedOptions => {
  const containers = new Set<string>();
  for (const format of filterFormatsByAdvanced(
    formats,
    { ...filters, container: null },
    mediaType,
  )) {
    if (format.ext) containers.add(format.ext.toLowerCase());
  }
  const fps = new Set<number>();
  if (mediaType === "video") {
    for (const format of filterFormatsByAdvanced(
      formats,
      { ...filters, fps: null },
      mediaType,
    )) {
      if (format.fps !== null && Math.round(format.fps) > 0) {
        fps.add(Math.round(format.fps));
      }
    }
  }
  const codecs = new Set<string>();
  for (const format of filterFormatsByAdvanced(
    formats,
    { ...filters, codec: null },
    mediaType,
  )) {
    const codec = getFormatCodecLabel(format, mediaType);
    if (codec) codecs.add(codec);
  }
  return {
    containers: [...containers].sort(),
    fps: [...fps].sort((a, b) => b - a),
    codecs: [...codecs].sort(),
  };
};

/**
 * Drops any filter that would leave no format (e.g. after the quality tile
 * changed). Filters are checked in a fixed order so the result is
 * deterministic.
 */
export const reconcileFilters = (
  formats: readonly DownloadFormatLike[],
  filters: AdvancedFilters,
  mediaType: MediaKind,
): AdvancedFilters => {
  let result: AdvancedFilters = { ...EMPTY_FILTERS };
  for (const key of ["container", "codec", "fps"] as const) {
    if (filters[key] === null) continue;
    const next = { ...result, [key]: filters[key] } as AdvancedFilters;
    if (filterFormatsByAdvanced(formats, next, mediaType).length > 0) {
      result = next;
    }
  }
  return result;
};

/** h:mm:ss for long media, m:ss otherwise. Empty string when unknown. */
export const formatMediaDuration = (seconds: number | null): string => {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${minutes}:${String(secs).padStart(2, "0")}`;
};

/**
 * Parses the upload date formats yt-dlp returns (YYYYMMDD or ISO 8601).
 * Returns null instead of guessing when the value is unusable.
 */
export const parseUploadDate = (raw: string | null): Date | null => {
  if (!raw) return null;
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(raw.trim());
  if (compact) {
    const date = new Date(
      Number(compact[1]),
      Number(compact[2]) - 1,
      Number(compact[3]),
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/** "1 Oct 2026" style date; null when the upload date is missing/invalid. */
export const formatUploadDate = (
  raw: string | null,
  locale?: string,
): string | null => {
  const date = parseUploadDate(raw);
  if (!date) return null;
  try {
    return date.toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return date.toLocaleDateString();
  }
};
