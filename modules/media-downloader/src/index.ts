import { requireOptionalNativeModule, type EventSubscription } from "expo";
import {
  parseNativeDownloadJob,
  type NativeDownloadJob,
} from "@/utils/media-tools/downloadState";

export type { NativeDownloadJob } from "@/utils/media-tools/downloadState";

export type YoutubeFormat = {
  formatId: string;
  ext: string | null;
  height: number | null;
  width: number | null;
  fps: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  audioBitrate: number | null;
  sizeBytes: number | null;
  note: string | null;
};

export type YoutubeVideoInfo = {
  id: string;
  webpageUrl: string;
  title: string | null;
  channel: string | null;
  channelUrl: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  uploadDate: string | null;
  description: string | null;
  formats: YoutubeFormat[];
};

export type DownloaderEngineInfo = {
  ytDlpVersion: string;
  ytDlpEjsVersion: string;
  pythonVersion: string;
  quickJsAvailable: boolean;
  ffmpegAvailable: boolean;
};

export type DownloadedYoutubeFile = {
  id: string;
  fileUri: string;
  filename: string;
  sizeBytes: number;
};

export type YoutubeDownloadProgress = {
  downloadId: string;
  downloadedBytes: number;
  expectedBytes: number | null;
};

export type StoredMediaFile = {
  fileUri: string;
  filename: string;
  sizeBytes: number;
};

export type StoredMediaFileInfo = {
  exists: boolean;
  sizeBytes: number;
};

export type NativeDownloadSettings = {
  wifiOnly?: boolean;
  progressNotifications?: boolean;
  completionNotifications?: boolean;
  failureNotifications?: boolean;
  autoRecover?: boolean;
  backgroundEnabled?: boolean;
  maxRetries?: number;
  language?: string;
};

export type NativeDownloadRequest = {
  id: string;
  provider: "direct" | "youtube";
  formatId?: string | null;
  sourceUrl: string;
  downloadUrl: string;
  filename: string;
  mimeType: string;
  mediaType: "video" | "audio";
  expectedBytes?: number | null;
  etag?: string | null;
  lastModified?: string | null;
  startPaused?: boolean;
};

type NativeMediaDownloader = {
  getEngineInfo(): Promise<DownloaderEngineInfo>;
  analyze(url: string): Promise<YoutubeVideoInfo>;
  addListener(
    eventName: "downloadProgress",
    listener: (progress: YoutubeDownloadProgress) => void,
  ): EventSubscription;
  addListener(
    eventName: "downloadJobChanged",
    listener: (job: NativeDownloadJob) => void,
  ): EventSubscription;
  configureDownloads(
    settings: NativeDownloadSettings,
  ): Promise<NativeDownloadJob[]>;
  enqueueDownload(request: NativeDownloadRequest): Promise<NativeDownloadJob>;
  pauseDownload(downloadId: string): Promise<NativeDownloadJob | null>;
  resumeDownload(downloadId: string): Promise<NativeDownloadJob | null>;
  cancelDownload(downloadId: string): Promise<NativeDownloadJob | null>;
  retryDownload(downloadId: string): Promise<NativeDownloadJob | null>;
  getDownload(downloadId: string): Promise<NativeDownloadJob | null>;
  getDownloads(): Promise<NativeDownloadJob[]>;
  reconcileDownloads(): Promise<NativeDownloadJob[]>;
  removeDownloadJob(downloadId: string): Promise<void>;
  removeTerminalDownloadJobs(): Promise<void>;
  download(
    url: string,
    formatId: string | null,
    downloadId: string,
  ): Promise<DownloadedYoutubeFile>;
  publishToDownloads(
    sourceUri: string,
    filename: string,
    mimeType: string,
  ): Promise<StoredMediaFile>;
  getDownloadInfo(fileUri: string): Promise<StoredMediaFileInfo>;
  deleteDownload(fileUri: string): Promise<boolean>;
  renameDownload(fileUri: string, filename: string): Promise<StoredMediaFile>;
  shareDownload(fileUri: string, filename: string, mimeType: string): Promise<void>;
  openDownload(fileUri: string, filename: string, mimeType: string): Promise<void>;
};

const nativeModule =
  requireOptionalNativeModule<NativeMediaDownloader>("MediaDownloader");

function getNativeModule(): NativeMediaDownloader {
  if (!nativeModule) {
    throw new Error("The native YouTube downloader is only available on Android.");
  }
  return nativeModule;
}

export function getDownloaderEngineInfo(): Promise<DownloaderEngineInfo> {
  return getNativeModule().getEngineInfo();
}

export function analyzeYoutubeVideo(url: string): Promise<YoutubeVideoInfo> {
  return getNativeModule().analyze(url);
}

export function downloadYoutubeVideo(
  url: string,
  formatId: string | null,
  downloadId: string,
  onProgress: (progress: YoutubeDownloadProgress) => void,
): Promise<DownloadedYoutubeFile> {
  const module = getNativeModule();
  const subscription = module.addListener("downloadProgress", (progress) => {
    if (progress.downloadId === downloadId) onProgress(progress);
  });
  return module
    .download(url, formatId, downloadId)
    .finally(() => subscription.remove());
}

export function publishMediaToDownloads(
  sourceUri: string,
  filename: string,
  mimeType: string,
): Promise<StoredMediaFile> {
  return getNativeModule().publishToDownloads(sourceUri, filename, mimeType);
}

export function getAndroidDownloadInfo(
  fileUri: string,
): Promise<StoredMediaFileInfo> {
  return getNativeModule().getDownloadInfo(fileUri);
}

export function deleteAndroidDownload(fileUri: string): Promise<boolean> {
  return getNativeModule().deleteDownload(fileUri);
}

export function renameAndroidDownload(
  fileUri: string,
  filename: string,
): Promise<StoredMediaFile> {
  return getNativeModule().renameDownload(fileUri, filename);
}

export function shareAndroidDownload(
  fileUri: string,
  filename: string,
  mimeType: string,
): Promise<void> {
  return getNativeModule().shareDownload(fileUri, filename, mimeType);
}

export function openAndroidDownload(
  fileUri: string,
  filename: string,
  mimeType: string,
): Promise<void> {
  return getNativeModule().openDownload(fileUri, filename, mimeType);
}

/** True when the Android-only native download manager is present in this build. */
export function isNativeDownloadManagerAvailable(): boolean {
  return nativeModule !== null &&
    typeof nativeModule.enqueueDownload === "function";
}

function parseJobList(value: unknown): NativeDownloadJob[] {
  if (!Array.isArray(value)) return [];
  const jobs: NativeDownloadJob[] = [];
  for (const entry of value) {
    const job = parseNativeDownloadJob(entry);
    if (job) jobs.push(job);
  }
  return jobs;
}

async function nativeJob(
  promise: Promise<unknown>,
): Promise<NativeDownloadJob | null> {
  return parseNativeDownloadJob(await promise);
}

export async function configureNativeDownloads(
  settings: NativeDownloadSettings,
): Promise<NativeDownloadJob[]> {
  return parseJobList(await getNativeModule().configureDownloads(settings));
}

export async function enqueueNativeDownload(
  request: NativeDownloadRequest,
): Promise<NativeDownloadJob> {
  const job = parseNativeDownloadJob(
    await getNativeModule().enqueueDownload(request),
  );
  if (!job) {
    throw new Error("The native download manager returned an invalid job.");
  }
  return job;
}

export function pauseNativeDownload(
  downloadId: string,
): Promise<NativeDownloadJob | null> {
  return nativeJob(getNativeModule().pauseDownload(downloadId));
}

export function resumeNativeDownload(
  downloadId: string,
): Promise<NativeDownloadJob | null> {
  return nativeJob(getNativeModule().resumeDownload(downloadId));
}

export function cancelNativeDownload(
  downloadId: string,
): Promise<NativeDownloadJob | null> {
  return nativeJob(getNativeModule().cancelDownload(downloadId));
}

export function retryNativeDownload(
  downloadId: string,
): Promise<NativeDownloadJob | null> {
  return nativeJob(getNativeModule().retryDownload(downloadId));
}

export function getNativeDownload(
  downloadId: string,
): Promise<NativeDownloadJob | null> {
  return nativeJob(getNativeModule().getDownload(downloadId));
}

export async function getNativeDownloads(): Promise<NativeDownloadJob[]> {
  return parseJobList(await getNativeModule().getDownloads());
}

export async function reconcileNativeDownloads(): Promise<NativeDownloadJob[]> {
  return parseJobList(await getNativeModule().reconcileDownloads());
}

export function removeNativeDownloadJob(downloadId: string): Promise<void> {
  return getNativeModule().removeDownloadJob(downloadId);
}

export function removeTerminalNativeDownloadJobs(): Promise<void> {
  return getNativeModule().removeTerminalDownloadJobs();
}

/**
 * Subscribes to authoritative native job changes. Malformed payloads are
 * dropped; callers should also reconcile with a snapshot on reconnect.
 */
export function onNativeDownloadChanged(
  listener: (job: NativeDownloadJob) => void,
): EventSubscription | null {
  if (!isNativeDownloadManagerAvailable()) return null;
  const module = getNativeModule();
  return module.addListener("downloadJobChanged", (raw: unknown) => {
    const job = parseNativeDownloadJob(raw);
    if (job) listener(job);
  });
}
