// Pure derivations for the unified Downloads screen (Library / Queue /
// History). No React Native imports so they can be unit-tested in Node.
import type {
  DownloadStatus,
  MediaDownload,
} from "../../services/media-tools/mediaDatabase.ts";

export const DOWNLOADS_TABS = ["library", "queue", "history"] as const;
export type DownloadsTab = (typeof DOWNLOADS_TABS)[number];

/** Reads the `tab` route parameter; anything unknown opens the Library. */
export function parseDownloadsTab(value: unknown): DownloadsTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" &&
    (DOWNLOADS_TABS as readonly string[]).includes(raw)
    ? (raw as DownloadsTab)
    : "library";
}

// ---- Library ----

export type LibraryMediaFilter = "all" | "video" | "audio";
export const LIBRARY_SORTS = [
  "newest",
  "oldest",
  "name-asc",
  "name-desc",
  "size-desc",
  "size-asc",
] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];
export type LibraryLayout = "list" | "grid";

/** Reads an optional `filter` route parameter; unknown values are ignored. */
export function parseLibraryFilterParam(
  value: unknown,
): LibraryMediaFilter | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "video" || raw === "audio" || raw === "all" ? raw : null;
}

export type LibraryPreferences = {
  filter: LibraryMediaFilter;
  sort: LibrarySort;
  layout: LibraryLayout;
};

export const DEFAULT_LIBRARY_PREFERENCES: LibraryPreferences = {
  filter: "all",
  sort: "newest",
  layout: "list",
};

/** Validates persisted library preferences field by field. */
export function parseLibraryPreferences(raw: string | null): LibraryPreferences {
  if (!raw) return DEFAULT_LIBRARY_PREFERENCES;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return DEFAULT_LIBRARY_PREFERENCES;
    }
    const record = parsed as Record<string, unknown>;
    const filter =
      record.filter === "video" ||
      record.filter === "audio" ||
      record.filter === "all"
        ? record.filter
        : DEFAULT_LIBRARY_PREFERENCES.filter;
    const sort =
      typeof record.sort === "string" &&
      (LIBRARY_SORTS as readonly string[]).includes(record.sort)
        ? (record.sort as LibrarySort)
        : DEFAULT_LIBRARY_PREFERENCES.sort;
    const layout =
      record.layout === "grid" || record.layout === "list"
        ? record.layout
        : DEFAULT_LIBRARY_PREFERENCES.layout;
    return { filter, sort, layout };
  } catch {
    return DEFAULT_LIBRARY_PREFERENCES;
  }
}

/** Downloaded media that is available: completed with a published file. */
export function isLibraryItem(item: MediaDownload): boolean {
  return item.status === "completed" && !!item.fileUri;
}

/** Known file size, or null when neither transferred nor expected size is known. */
export function getKnownFileSize(item: MediaDownload): number | null {
  if (item.downloadedBytes > 0) return item.downloadedBytes;
  return typeof item.expectedBytes === "number" && item.expectedBytes > 0
    ? item.expectedBytes
    : null;
}

/** Upper-case file extension (e.g. "MP4"), or null when the name has none. */
export function getFileExtension(filename: string): string | null {
  const match = /\.([a-z0-9]{2,5})$/i.exec(filename.trim());
  return match ? match[1].toUpperCase() : null;
}

/** File name without its extension (rename prefill; never changes the file). */
export function getFilenameStem(filename: string): string {
  return filename.replace(/\.[a-z0-9]{2,5}$/i, "");
}

/**
 * Display name entered in the Rename dialog → requested file name. The
 * original extension is always kept: a typed copy of it is not duplicated,
 * and the file type cannot be changed by renaming. Returns null when the
 * entered name is empty. Storage-safe sanitizing stays in the manager.
 */
export function buildRenamedFilename(
  input: string,
  originalFilename: string,
): string | null {
  const match = /\.([a-z0-9]{2,5})$/i.exec(originalFilename.trim());
  const extension = match ? match[1] : null;
  let stem = input.trim();
  if (extension && stem.toLowerCase().endsWith(`.${extension.toLowerCase()}`)) {
    stem = stem.slice(0, -(extension.length + 1)).trim();
  }
  if (!stem) return null;
  return extension ? `${stem}.${extension}` : stem;
}

const completedTime = (item: MediaDownload) =>
  item.completedAt ?? item.createdAt;

const normalizedQuery = (query: string) => query.trim().toLocaleLowerCase();

export function matchesQuery(item: MediaDownload, query: string): boolean {
  const needle = normalizedQuery(query);
  return !needle || item.filename.toLocaleLowerCase().includes(needle);
}

function compareLibrary(
  sort: LibrarySort,
): (a: MediaDownload, b: MediaDownload) => number {
  const byNewest = (a: MediaDownload, b: MediaDownload) =>
    completedTime(b) - completedTime(a) || a.id.localeCompare(b.id);
  switch (sort) {
    case "oldest":
      return (a, b) =>
        completedTime(a) - completedTime(b) || a.id.localeCompare(b.id);
    case "name-asc":
    case "name-desc": {
      const direction = sort === "name-asc" ? 1 : -1;
      return (a, b) =>
        direction *
          a.filename.localeCompare(b.filename, undefined, {
            sensitivity: "base",
            numeric: true,
          }) || byNewest(a, b);
    }
    case "size-desc":
    case "size-asc": {
      const direction = sort === "size-asc" ? 1 : -1;
      return (a, b) => {
        const sizeA = getKnownFileSize(a);
        const sizeB = getKnownFileSize(b);
        // Unknown sizes always sort last instead of pretending to be zero.
        if (sizeA === null && sizeB === null) return byNewest(a, b);
        if (sizeA === null) return 1;
        if (sizeB === null) return -1;
        return direction * (sizeA - sizeB) || byNewest(a, b);
      };
    }
    case "newest":
    default:
      return byNewest;
  }
}

export function getLibraryItems(
  downloads: readonly MediaDownload[],
  {
    filter,
    sort,
    query,
  }: { filter: LibraryMediaFilter; sort: LibrarySort; query: string },
): MediaDownload[] {
  return downloads
    .filter(isLibraryItem)
    .filter((item) => filter === "all" || item.mediaType === filter)
    .filter((item) => matchesQuery(item, query))
    .sort(compareLibrary(sort));
}

// ---- Queue ----

export type QueueSectionKey = "active" | "waiting" | "queued" | "paused";

const QUEUE_SECTION_BY_STATUS: Partial<Record<DownloadStatus, QueueSectionKey>> =
  {
    preparing: "active",
    downloading: "active",
    processing: "active",
    finalizing: "active",
    recovering: "active",
    waiting_for_network: "waiting",
    interrupted: "waiting",
    queued: "queued",
    paused: "paused",
  };

const QUEUE_SECTION_ORDER: readonly QueueSectionKey[] = [
  "active",
  "waiting",
  "queued",
  "paused",
];

/** True for every job that has not reached a terminal state. */
export function isOutstandingStatus(status: DownloadStatus): boolean {
  return QUEUE_SECTION_BY_STATUS[status] !== undefined;
}

export function getOutstandingCount(downloads: readonly MediaDownload[]): number {
  return downloads.filter((item) => isOutstandingStatus(item.status)).length;
}

export type QueueSection = { key: QueueSectionKey; data: MediaDownload[] };

/**
 * Groups outstanding jobs by state. Within a section jobs keep submission
 * order (oldest first) because the native queue runs in that order. Empty
 * sections are omitted.
 */
export function getQueueSections(
  downloads: readonly MediaDownload[],
  query = "",
): QueueSection[] {
  const buckets = new Map<QueueSectionKey, MediaDownload[]>();
  for (const item of downloads) {
    const key = QUEUE_SECTION_BY_STATUS[item.status];
    if (!key || !matchesQuery(item, query)) continue;
    const bucket = buckets.get(key) ?? [];
    bucket.push(item);
    buckets.set(key, bucket);
  }
  return QUEUE_SECTION_ORDER.flatMap((key) => {
    const data = buckets.get(key);
    if (!data?.length) return [];
    data.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    return [{ key, data }];
  });
}

/** 1-based position among queued jobs (submission order), or null. */
export function getQueuePositions(
  downloads: readonly MediaDownload[],
): Map<string, number> {
  const queued = downloads
    .filter((item) => item.status === "queued")
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return new Map(queued.map((item, index) => [item.id, index + 1]));
}

/**
 * Estimated seconds remaining. Only reported when the total size and a
 * positive measured speed are both known; never fabricated.
 */
export function getRemainingSeconds(
  item: MediaDownload,
  speedBytesPerSecond: number | undefined,
): number | null {
  if (
    typeof item.expectedBytes !== "number" ||
    item.expectedBytes <= 0 ||
    typeof speedBytesPerSecond !== "number" ||
    !Number.isFinite(speedBytesPerSecond) ||
    speedBytesPerSecond <= 0
  ) {
    return null;
  }
  return Math.ceil(
    Math.max(0, item.expectedBytes - item.downloadedBytes) /
      speedBytesPerSecond,
  );
}

export type QueueControls = {
  pause: boolean;
  resume: boolean;
  cancel: boolean;
};

/**
 * Applicable controls. Native capability flags are authoritative on Android;
 * the JS-queue fallback (iOS/web) keeps its previous status-based rules.
 */
export function getQueueControls(
  item: MediaDownload,
  native: boolean,
): QueueControls {
  if (native) {
    return {
      pause: item.canPause,
      resume:
        item.canResume ||
        item.status === "paused" ||
        item.status === "waiting_for_network",
      cancel: item.canCancel,
    };
  }
  const directDownloading =
    item.provider === "direct" && item.status === "downloading";
  return {
    pause: item.canPause || directDownloading,
    resume: item.canResume || item.status === "paused",
    cancel:
      item.canCancel ||
      item.status === "queued" ||
      item.status === "paused" ||
      directDownloading,
  };
}

// ---- History ----

export type HistoryFilter = "all" | "completed" | "failed" | "cancelled";
const HISTORY_STATUSES: readonly DownloadStatus[] = [
  "completed",
  "failed",
  "cancelled",
];

export function isHistoryItem(item: MediaDownload): boolean {
  return HISTORY_STATUSES.includes(item.status) && !item.historyHidden;
}

/** Best available completion/failure time for a terminal record. */
export function getHistoryTimestamp(item: MediaDownload): number {
  return item.completedAt ?? item.updatedAt ?? item.createdAt;
}

export type HistoryGroupKey = "today" | "yesterday" | "earlier";
export type HistorySection = { key: HistoryGroupKey; data: MediaDownload[] };

function startOfLocalDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function getHistoryGroup(timestamp: number, now: number): HistoryGroupKey {
  const today = startOfLocalDay(now);
  if (timestamp >= today) return "today";
  const yesterdayDate = new Date(today);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  return timestamp >= yesterdayDate.getTime() ? "yesterday" : "earlier";
}

export function getHistorySections(
  downloads: readonly MediaDownload[],
  { filter, query, now }: { filter: HistoryFilter; query: string; now: number },
): HistorySection[] {
  const visible = downloads
    .filter(isHistoryItem)
    .filter((item) => filter === "all" || item.status === filter)
    .filter((item) => matchesQuery(item, query))
    .sort(
      (a, b) =>
        getHistoryTimestamp(b) - getHistoryTimestamp(a) ||
        a.id.localeCompare(b.id),
    );
  const order: HistoryGroupKey[] = ["today", "yesterday", "earlier"];
  const groups = new Map<HistoryGroupKey, MediaDownload[]>();
  for (const item of visible) {
    const key = getHistoryGroup(getHistoryTimestamp(item), now);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return order.flatMap((key) => {
    const data = groups.get(key);
    return data?.length ? [{ key, data }] : [];
  });
}

/**
 * In-memory counterpart of `clearMediaDownloadHistory`: failed/cancelled
 * records and completed records without a file are dropped, completed
 * records with a file are hidden from history (and stay in the Library),
 * and outstanding jobs are untouched.
 */
export function applyHistoryClear(
  downloads: readonly MediaDownload[],
): MediaDownload[] {
  return downloads.flatMap((item) => {
    if (item.status === "failed" || item.status === "cancelled") return [];
    if (item.status === "completed") {
      return item.fileUri ? [{ ...item, historyHidden: true }] : [];
    }
    return [item];
  });
}

/** Ids among `ids` that are still present (stable-id selection pruning). */
export function pruneSelection(
  selected: ReadonlySet<string>,
  availableIds: readonly string[],
): Set<string> {
  const available = new Set(availableIds);
  return new Set([...selected].filter((id) => available.has(id)));
}
