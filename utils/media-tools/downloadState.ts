import type {
  DownloadStatus,
  MediaDownload,
} from "@/services/media-tools/mediaDatabase";

/**
 * Pure download state-machine, retry and native-snapshot logic shared by the
 * React Native context (and unit tests). The native manager is authoritative
 * for execution; these helpers only normalize/validate what it reports and
 * decide legacy-record migration. No I/O, no React.
 */

export const DOWNLOAD_STATUSES: readonly DownloadStatus[] = [
  "queued",
  "preparing",
  "downloading",
  "paused",
  "waiting_for_network",
  "interrupted",
  "recovering",
  "processing",
  "finalizing",
  "completed",
  "failed",
  "cancelled",
];

const TRANSITIONS: Record<DownloadStatus, readonly DownloadStatus[]> = {
  queued: ["preparing", "paused", "waiting_for_network", "cancelled"],
  preparing: [
    "downloading",
    "paused",
    "waiting_for_network",
    "interrupted",
    "failed",
    "cancelled",
  ],
  downloading: [
    "processing",
    "finalizing",
    "paused",
    "waiting_for_network",
    "interrupted",
    "failed",
    "cancelled",
  ],
  paused: ["queued", "cancelled"],
  waiting_for_network: ["queued", "paused", "cancelled"],
  interrupted: ["recovering", "queued", "paused", "failed", "cancelled"],
  recovering: ["queued", "waiting_for_network", "paused", "failed", "cancelled"],
  processing: ["finalizing", "paused", "interrupted", "failed", "cancelled"],
  finalizing: ["completed", "interrupted", "failed", "cancelled"],
  failed: ["queued", "cancelled"],
  completed: [],
  // Manual user retry only; nothing may restart a cancelled job automatically.
  cancelled: ["queued"],
};

export function canTransitionDownloadStatus(
  from: DownloadStatus,
  to: DownloadStatus,
): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}

export function isTerminalDownloadStatus(status: DownloadStatus): boolean {
  return status === "completed" || status === "cancelled";
}

export function isRecoverableDownloadStatus(status: DownloadStatus): boolean {
  return (
    status === "queued" ||
    status === "waiting_for_network" ||
    status === "interrupted" ||
    status === "recovering" ||
    status === "preparing" ||
    status === "downloading" ||
    status === "processing" ||
    status === "finalizing"
  );
}

/** Recovery decision for a persisted job found again after process death. */
export type RecoveryDecision =
  | "keep" // paused / terminal / already executing elsewhere — untouched
  | "queue" // eligible to (re)enter the queue
  | "wait-for-network"; // eligible only once an eligible network exists

export function getRecoveryDecision(
  status: DownloadStatus,
  options: { wifiOnly: boolean; onWifi: boolean; hasNetwork: boolean },
): RecoveryDecision {
  if (!isRecoverableDownloadStatus(status)) return "keep";
  if (!options.hasNetwork) return "wait-for-network";
  if (options.wifiOnly && !options.onWifi) return "wait-for-network";
  return "queue";
}

/** Bounded exponential backoff mirroring the native policy. */
export function getRetryDelayMs(
  retryCount: number,
  retryAfterMs?: number | null,
): number {
  const MAX_BACKOFF_MS = 60_000;
  if (retryAfterMs != null && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    return Math.min(MAX_BACKOFF_MS, Math.floor(retryAfterMs));
  }
  const exponent = Math.min(6, Math.max(0, Math.floor(retryCount) - 1));
  return Math.min(MAX_BACKOFF_MS, 2_000 * 2 ** exponent);
}

export type DownloadErrorCategory =
  | "temporary-network"
  | "network-unavailable"
  | "wifi-required"
  | "timeout"
  | "temporary-server"
  | "rate-limited"
  | "expired-url"
  | "invalid-url"
  | "unsupported-format"
  | "insufficient-storage"
  | "permission"
  | "corrupt-file"
  | "processing"
  | "user-cancellation"
  | "unknown";

const ERROR_CATEGORIES: Record<string, DownloadErrorCategory> = {
  ERR_DOWNLOAD_NETWORK: "temporary-network",
  ERR_DOWNLOAD_TIMEOUT: "timeout",
  ERR_DOWNLOAD_RATE_LIMITED: "rate-limited",
  ERR_DOWNLOAD_SERVER: "temporary-server",
  ERR_DOWNLOAD_EXPIRED: "expired-url",
  ERR_DOWNLOAD_INVALID: "invalid-url",
  ERR_DOWNLOAD_UNSUPPORTED_FORMAT: "unsupported-format",
  ERR_DOWNLOAD_STORAGE: "insufficient-storage",
  ERR_DOWNLOAD_PERMISSION: "permission",
  ERR_DOWNLOAD_CORRUPT: "corrupt-file",
  ERR_DOWNLOAD_PROCESSING: "processing",
};

const RETRYABLE_CATEGORIES = new Set<DownloadErrorCategory>([
  "temporary-network",
  "timeout",
  "rate-limited",
  "temporary-server",
  "expired-url",
]);

export function classifyDownloadError(
  errorCode: string | null | undefined,
): { category: DownloadErrorCategory; retryable: boolean } {
  const category =
    (errorCode && ERROR_CATEGORIES[errorCode]) || "unknown";
  return { category, retryable: RETRYABLE_CATEGORIES.has(category) };
}

export function shouldAutoRetry(
  errorCode: string | null | undefined,
  retryCount: number,
  maxRetries: number,
  autoRecover: boolean,
): boolean {
  return (
    autoRecover &&
    retryCount < Math.max(0, maxRetries) &&
    classifyDownloadError(errorCode).retryable
  );
}

/** Shape emitted by the native download manager (modules/media-downloader). */
export type NativeDownloadJob = {
  id: string;
  provider: "direct" | "youtube";
  formatId: string | null;
  sourceUrl: string;
  downloadUrl: string;
  filename: string;
  mimeType: string;
  mediaType: "video" | "audio";
  expectedBytes: number | null;
  downloadedBytes: number;
  status: DownloadStatus;
  fileUri: string | null;
  etag: string | null;
  lastModified: string | null;
  retryCount: number;
  nextRetryAt: number | null;
  resumeSupported: boolean;
  errorCode: string | null;
  error: string | null;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
  progress: number | null;
  speedBytesPerSecond: number | null;
  etaSeconds: number | null;
  canPause: boolean;
  canResume: boolean;
  canCancel: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(
  record: Record<string, unknown>,
  key: string,
): string | null {
  const value = record[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function readNullableString(
  record: Record<string, unknown>,
  key: string,
): string | null {
  const value = record[key];
  return typeof value === "string" ? value : null;
}

function readFiniteNumber(
  record: Record<string, unknown>,
  key: string,
): number | null {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readBoolean(record: Record<string, unknown>, key: string): boolean {
  return record[key] === true;
}

/**
 * Validates an untrusted native payload. Returns null for malformed jobs so a
 * bad event can never corrupt UI state. Unknown sizes stay null — never
 * coerced to zero or a fabricated percentage.
 */
export function parseNativeDownloadJob(value: unknown): NativeDownloadJob | null {
  if (!isRecord(value)) return null;
  const id = readString(value, "id");
  const status = readString(value, "status") as DownloadStatus | null;
  const provider = readString(value, "provider");
  if (!id || !status || !(DOWNLOAD_STATUSES as readonly string[]).includes(status)) {
    return null;
  }
  if (provider !== "direct" && provider !== "youtube") return null;
  const mediaType = value.mediaType === "audio" ? "audio" : "video";
  const downloadedBytes = readFiniteNumber(value, "downloadedBytes") ?? 0;
  const expectedRaw = readFiniteNumber(value, "expectedBytes");
  const progressRaw = readFiniteNumber(value, "progress");
  return {
    id,
    provider,
    formatId: readNullableString(value, "formatId"),
    sourceUrl: readString(value, "sourceUrl") ?? "",
    downloadUrl: readString(value, "downloadUrl") ?? "",
    filename: readString(value, "filename") ?? "media",
    mimeType: readString(value, "mimeType") ?? "application/octet-stream",
    mediaType,
    expectedBytes:
      expectedRaw !== null && expectedRaw > 0 ? expectedRaw : null,
    downloadedBytes: Math.max(0, downloadedBytes),
    status,
    fileUri: readNullableString(value, "fileUri"),
    etag: readNullableString(value, "etag"),
    lastModified: readNullableString(value, "lastModified"),
    retryCount: Math.max(0, Math.floor(readFiniteNumber(value, "retryCount") ?? 0)),
    nextRetryAt: readFiniteNumber(value, "nextRetryAt"),
    resumeSupported: readBoolean(value, "resumeSupported"),
    errorCode: readNullableString(value, "errorCode"),
    error: readNullableString(value, "error"),
    createdAt: readFiniteNumber(value, "createdAt") ?? 0,
    updatedAt: readFiniteNumber(value, "updatedAt") ?? 0,
    completedAt: readFiniteNumber(value, "completedAt"),
    progress:
      progressRaw === null
        ? null
        : Math.min(1, Math.max(0, progressRaw)),
    speedBytesPerSecond: (() => {
      const speed = readFiniteNumber(value, "speedBytesPerSecond");
      return speed !== null && speed > 0 ? speed : null;
    })(),
    etaSeconds: (() => {
      const eta = readFiniteNumber(value, "etaSeconds");
      return eta !== null && eta >= 0 ? eta : null;
    })(),
    canPause: readBoolean(value, "canPause"),
    canResume: readBoolean(value, "canResume"),
    canCancel: readBoolean(value, "canCancel"),
  };
}

/**
 * Merges an authoritative native job into the presentation record.
 * Stale native snapshots (older `updatedAt`) never revert newer UI-owned
 * fields such as renames and playback position.
 */
export function mergeNativeJob(
  existing: MediaDownload,
  native: NativeDownloadJob,
): MediaDownload {
  if (native.updatedAt > 0 && existing.updatedAt > native.updatedAt) {
    // A newer local write (rename / last position) wins for identity fields;
    // execution fields still come from the native job below when it is newer
    // in status terms. Here the snapshot is stale overall: keep existing.
    return existing;
  }
  const wasCompleted = existing.status === "completed";
  return {
    ...existing,
    provider: native.provider,
    formatId: native.formatId,
    sourceUrl: native.sourceUrl || existing.sourceUrl,
    downloadUrl: native.downloadUrl || existing.downloadUrl,
    // Preserve a user rename of a completed file over the native filename.
    filename: wasCompleted && existing.filename ? existing.filename : native.filename,
    mimeType: native.mimeType || existing.mimeType,
    mediaType: native.mediaType,
    expectedBytes: native.expectedBytes,
    downloadedBytes: native.downloadedBytes,
    status: native.status,
    fileUri: wasCompleted && existing.fileUri ? existing.fileUri : native.fileUri,
    etag: native.etag,
    lastModified: native.lastModified,
    retryCount: native.retryCount,
    nextRetryAt: native.nextRetryAt,
    resumeSupported: native.resumeSupported,
    errorCode: native.errorCode,
    error: native.error,
    completedAt: native.completedAt,
    canPause: native.canPause,
    canResume: native.canResume,
    canCancel: native.canCancel,
    updatedAt: Math.max(existing.updatedAt, native.updatedAt),
    createdAt: existing.createdAt || native.createdAt,
  };
}

/** Builds a fresh presentation record from a native job (no existing record). */
export function nativeJobToMediaDownload(
  native: NativeDownloadJob,
): MediaDownload {
  return {
    id: native.id,
    provider: native.provider,
    formatId: native.formatId,
    sourceUrl: native.sourceUrl,
    downloadUrl: native.downloadUrl,
    filename: native.filename,
    mimeType: native.mimeType,
    mediaType: native.mediaType,
    expectedBytes: native.expectedBytes,
    downloadedBytes: native.downloadedBytes,
    status: native.status,
    fileUri: native.fileUri,
    resumeState: null,
    error: native.error,
    errorCode: native.errorCode,
    etag: native.etag,
    lastModified: native.lastModified,
    retryCount: native.retryCount,
    nextRetryAt: native.nextRetryAt,
    resumeSupported: native.resumeSupported,
    completedAt: native.completedAt,
    canPause: native.canPause,
    canResume: native.canResume,
    canCancel: native.canCancel,
    createdAt: native.createdAt || Date.now(),
    updatedAt: native.updatedAt || Date.now(),
    lastPosition: 0,
    historyHidden: false,
  };
}
