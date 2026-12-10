import { requireOptionalNativeModule, type EventSubscription } from "expo";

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

type NativeMediaDownloader = {
  getEngineInfo(): Promise<DownloaderEngineInfo>;
  analyze(url: string): Promise<YoutubeVideoInfo>;
  addListener(
    eventName: "downloadProgress",
    listener: (progress: YoutubeDownloadProgress) => void,
  ): EventSubscription;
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
