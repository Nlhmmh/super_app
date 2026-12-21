import type { AudioTrack } from "@/contexts";
import type { labelValuePair } from "@/utils/models";
import { isUnknownArtist } from "../../utils/musicMetadata.ts";
import type * as MediaLibrary from "expo-media-library/legacy";

export type MusicSort =
  | "name-asc"
  | "name-desc"
  | "newest"
  | "oldest"
  | "artist"
  | "duration";
export type IndexedMusicTrack = AudioTrack & { searchIndex: string };
export type MusicLibraryCache = {
  version: 2;
  updatedAt: number;
  tracks: IndexedMusicTrack[];
};

export const MUSIC_LIBRARY_CACHE_KEY = "music-library-index-v2";
export const MUSIC_FAVORITE_TRACKS_KEY = "music-favorite-tracks-v1";
export const LIBRARY_CACHE_MAX_AGE = 60 * 60 * 1000;
export const INITIAL_TRACK_PAGE_SIZE = 25;
export const SCAN_TRACK_PAGE_SIZE = 200;
export const INDEX_PUBLISH_BATCH_SIZE = 500;
export const SHORT_TRACK_FILTER_SECONDS = 15;
export const THIRTY_SECOND_TRACK_FILTER_SECONDS = 30;

export const getTitle = (filename: string) => filename.replace(/\.[^.]+$/, "");

export {
  getMusicTrackTitle as formatMusicTrackTitle,
  getMusicDisplayTitle,
} from "./musicDisplayUtils.ts";

// Filtering re-runs on every search/sort/toggle change; decoding and regex
// matching each URI every time is the most expensive part, so remember the
// answer per track object (identity is stable across recomputes).
const recordingFolderCache = new WeakMap<object, boolean>();
const isTrackInRecordingFolder = (track: AudioTrack) => {
  const cached = recordingFolderCache.get(track);
  if (cached !== undefined) return cached;
  const result = isInRecordingFolder(track.uri);
  recordingFolderCache.set(track, result);
  return result;
};

export const isInRecordingFolder = (uri: string) => {
  let path = uri;
  try {
    path = decodeURIComponent(uri);
  } catch {
    // Keep the original URI when it contains invalid escape sequences.
  }
  return /(?:^|[\\/])(?:call[ _-]?recordings?|recordings?)(?:[\\/]|$)/i.test(
    path,
  );
};

export const getMusicTrackLocation = (uri: string) => {
  if (!uri.startsWith("file://")) return null;
  let path = uri.slice("file://".length);
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the original path when it contains invalid escape sequences.
  }
  const lastSeparator = path.lastIndexOf("/");
  return lastSeparator < 0 ? null : path.slice(0, lastSeparator) || "/";
};

export const formatMusicTrackDate = (
  creationTime: number | undefined,
  locale: string,
) => {
  if (
    typeof creationTime !== "number" ||
    !Number.isFinite(creationTime) ||
    creationTime <= 0
  ) {
    return null;
  }
  const timestamp = creationTime > 1e12 ? creationTime : creationTime * 1000;
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const parseCachedTrack = (value: unknown): AudioTrack | null => {
  if (
    !isRecord(value) ||
    typeof value.uri !== "string" ||
    typeof value.title !== "string"
  ) {
    return null;
  }

  return {
    uri: value.uri,
    title: value.title,
    id: typeof value.id === "string" ? value.id : undefined,
    filename: typeof value.filename === "string" ? value.filename : undefined,
    fileSize: typeof value.fileSize === "number" ? value.fileSize : undefined,
    artist: typeof value.artist === "string" ? value.artist : undefined,
    album: typeof value.album === "string" ? value.album : undefined,
    artwork: typeof value.artwork === "string" ? value.artwork : undefined,
    creationTime:
      typeof value.creationTime === "number" ? value.creationTime : undefined,
    duration: typeof value.duration === "number" ? value.duration : undefined,
    kind:
      value.kind === "music" || value.kind === "radio" ? value.kind : "music",
  };
};

export const indexTrack = (track: AudioTrack): IndexedMusicTrack => ({
  ...track,
  searchIndex: [track.title, track.artist, track.album]
    .filter((value): value is string => typeof value === "string")
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase(),
});

export const mergeTracks = (
  ...trackLists: IndexedMusicTrack[][]
): IndexedMusicTrack[] => {
  const tracksByUri = new Map<string, IndexedMusicTrack>();
  trackLists.forEach((tracks) => {
    tracks.forEach((track) => {
      const existing = tracksByUri.get(track.uri);
      const sameTrack =
        existing !== undefined &&
        existing.title === track.title &&
        existing.album === track.album &&
        existing.duration === track.duration;
      if (!sameTrack) {
        tracksByUri.set(track.uri, track);
        return;
      }
      const artist =
        isUnknownArtist(track.artist) && !isUnknownArtist(existing.artist)
          ? existing.artist
          : track.artist;
      const artwork = track.artwork || existing.artwork;
      // Inputs are already indexed; only rebuild the index when merging
      // actually changed searchable metadata.
      tracksByUri.set(
        track.uri,
        artist === track.artist && artwork === track.artwork
          ? track
          : indexTrack({ ...track, artist, artwork }),
      );
    });
  });
  return Array.from(tracksByUri.values());
};

export const mapMediaAsset = (asset: MediaLibrary.Asset): IndexedMusicTrack =>
  indexTrack({
    kind: "music",
    id: asset.id,
    uri: asset.uri,
    filename: asset.filename,
    title: getTitle(asset.filename),
    creationTime:
      asset.creationTime > 0 ? asset.creationTime : asset.modificationTime,
    duration: asset.duration,
  });

export const parseMusicLibraryCache = (
  raw: string | null,
): MusicLibraryCache | null => {
  if (!raw) return null;
  const parsed: unknown = JSON.parse(raw);
  if (
    !isRecord(parsed) ||
    parsed.version !== 2 ||
    typeof parsed.updatedAt !== "number" ||
    !Array.isArray(parsed.tracks)
  ) {
    throw new Error("Invalid cached music library index");
  }
  return {
    version: 2,
    updatedAt: parsed.updatedAt,
    tracks: parsed.tracks
      .map(parseCachedTrack)
      .filter((track): track is AudioTrack => track !== null)
      .map(indexTrack),
  };
};

export type MusicTrackFilterOptions = {
  query: string;
  showFavoritesOnly: boolean;
  favoriteUris: ReadonlySet<string>;
  hideShortTracks: boolean;
  hideTracksUnder30Seconds: boolean;
  hideCallRecordings: boolean;
};

/**
 * Orders merged tracks the way the media library returned them, so the cached
 * index's first page matches the next quick change check.
 */
export const orderTracksByDiscovery = (
  mergedTracks: readonly IndexedMusicTrack[],
  discoveredTracks: readonly IndexedMusicTrack[],
): IndexedMusicTrack[] => {
  const mergedByUri = new Map(mergedTracks.map((track) => [track.uri, track]));
  const ordered: IndexedMusicTrack[] = [];
  discoveredTracks.forEach((track) => {
    const merged = mergedByUri.get(track.uri);
    if (!merged) return;
    ordered.push(merged);
    mergedByUri.delete(track.uri);
  });
  return ordered;
};

// One shared collator: `localeCompare` with options builds one per call.
const titleCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

/** Same ordering as the library screen (`useMusicLibrary.sortedTracks`). */
export const sortMusicTracks = <T extends AudioTrack>(
  tracks: readonly T[],
  sortMode: MusicSort,
): T[] =>
  [...tracks].sort((a, b) => {
    if (sortMode === "name-asc" || sortMode === "name-desc") {
      const nameOrder = titleCollator.compare(a.title || "", b.title || "");
      return sortMode === "name-asc" ? nameOrder : -nameOrder;
    }
    if (sortMode === "artist") {
      return titleCollator.compare(a.artist || "", b.artist || "");
    }
    if (sortMode === "duration") {
      return Number(b.duration || 0) - Number(a.duration || 0);
    }
    const dateDifference =
      Number(a.creationTime || 0) - Number(b.creationTime || 0);
    return sortMode === "newest" ? -dateDifference : dateDifference;
  });

const trackSearchText = (track: AudioTrack): string => {
  const indexed = track as IndexedMusicTrack;
  if (typeof indexed.searchIndex === "string") return indexed.searchIndex;
  return [track.title, track.artist, track.album]
    .filter((value): value is string => typeof value === "string")
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase();
};

/** Same filtering as the library screen (`useMusicLibrary.visibleTracks`). */
export const filterMusicTracks = <T extends AudioTrack>(
  tracks: readonly T[],
  options: MusicTrackFilterOptions,
): T[] => {
  const query = options.query.trim().toLocaleLowerCase();
  return tracks.filter((track) => {
    if (options.showFavoritesOnly && !options.favoriteUris.has(track.uri)) {
      return false;
    }
    if (
      options.hideShortTracks &&
      typeof track.duration === "number" &&
      track.duration > 0 &&
      track.duration < SHORT_TRACK_FILTER_SECONDS
    ) {
      return false;
    }
    if (
      options.hideTracksUnder30Seconds &&
      typeof track.duration === "number" &&
      track.duration > 0 &&
      track.duration < THIRTY_SECOND_TRACK_FILTER_SECONDS
    ) {
      return false;
    }
    if (options.hideCallRecordings && isTrackInRecordingFolder(track)) {
      return false;
    }
    return trackSearchText(track).includes(query);
  });
};

export const createMusicSortOptions = (
  translate: (key: string) => string,
): labelValuePair[] => [
  { label: translate("music.sort-newest"), value: "newest" },
  { label: translate("music.sort-oldest"), value: "oldest" },
  { label: translate("music.sort-name-asc"), value: "name-asc" },
  { label: translate("music.sort-name-desc"), value: "name-desc" },
  { label: translate("music.sort-artist"), value: "artist" },
  { label: translate("music.sort-duration"), value: "duration" },
];
