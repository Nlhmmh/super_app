import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, DownloadTask, File, Paths } from "expo-file-system";
import * as Network from "expo-network";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, Platform } from "react-native";
import {
  downloadYoutubeVideo,
  type YoutubeDownloadProgress,
} from "@/modules/media-downloader/src";
import {
  clearMediaDownloadHistory,
  getMediaDatabase,
  listMediaDownloads,
  removeMediaDownload,
  saveMediaDownload,
  type DownloadStatus,
  type MediaDownload,
} from "@/services/media-tools/mediaDatabase";
import {
  createDirectDownloadTask,
  inspectDirectMediaUrl,
  restoreDirectDownloadTask,
} from "@/services/media-tools/providers/DirectDownloadProvider";
import {
  filenameFromUrl,
  sanitizeMediaFilename,
} from "@/utils/media-tools/filenameSanitizer";
import { normalizeMediaUrl } from "@/utils/media-tools/urlValidator";
import {
  deleteMediaFile,
  getMediaFileInfo,
  renameMediaFile,
  storeMediaInDownloads,
} from "@/services/media-tools/mediaStorage";

const WIFI_ONLY_KEY = "media-tools.wifi-only";
const DOWNLOAD_FOLDER = "media-tools";
const PROGRESS_INTERVAL_MS = 900;
const EXTRA_STORAGE_BYTES = 16 * 1024 * 1024;
const APP_BACKGROUNDED_MESSAGE =
  "Paused while the app is in the background. Resume when the app is open.";

type DownloadInput = {
  url: string;
  filename?: string;
};

type YoutubeDownloadInput = {
  url: string;
  formatId: string;
  title: string;
  mediaType: "video" | "audio";
};

type DownloadManagerValue = {
  downloads: MediaDownload[];
  speeds: Record<string, number>;
  isReady: boolean;
  error: string | null;
  wifiOnly: boolean;
  setWifiOnly: (enabled: boolean) => Promise<void>;
  enqueue: (input: DownloadInput) => Promise<void>;
  enqueueYoutube: (input: YoutubeDownloadInput) => Promise<void>;
  pause: (id: string) => Promise<void>;
  resume: (id: string) => Promise<void>;
  cancel: (id: string) => Promise<void>;
  retry: (id: string) => Promise<void>;
  delete: (id: string, deleteFile?: boolean) => Promise<void>;
  rename: (id: string, name: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  setLastPosition: (id: string, position: number) => Promise<void>;
};

const DownloadManagerContext = createContext<DownloadManagerValue | null>(null);

function isActive(status: DownloadStatus): boolean {
  return (
    status === "preparing" ||
    status === "downloading" ||
    status === "processing"
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The download failed.";
}

function mediaDirectory(): Directory {
  return new Directory(Paths.cache, DOWNLOAD_FOLDER);
}

function legacyMediaDirectory(): Directory {
  return new Directory(Paths.document, DOWNLOAD_FOLDER);
}

function getTemporaryFile(id: string): File {
  return new File(mediaDirectory(), `${id}.part`);
}

function deleteFileIfPresent(file: File): void {
  if (file.exists) file.delete();
}

function withExtension(name: string, mimeType: string): string {
  if (/\.[a-z0-9]{2,5}$/i.test(name)) return name;
  const [type, rawSubtype] = mimeType.toLowerCase().split("/");
  const subtype = rawSubtype?.split("+")[0];
  const knownExtensions: Record<string, string> = {
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/x-m4a": "m4a",
    "audio/x-aac": "aac",
    "audio/x-wav": "wav",
    "video/quicktime": "mov",
    "video/x-matroska": "mkv",
    "video/x-msvideo": "avi",
  };
  const extension = knownExtensions[`${type}/${rawSubtype}`] ?? subtype;
  return extension && /^[a-z0-9]{2,5}$/.test(extension)
    ? `${name}.${extension}`
    : name;
}

function getMimeType(filename: string, mediaType: "video" | "audio"): string {
  const extension = filename.split(".").pop()?.toLowerCase();
  const audioMimeTypes: Record<string, string> = {
    aac: "audio/aac",
    flac: "audio/flac",
    m4a: "audio/mp4",
    mp3: "audio/mpeg",
    opus: "audio/opus",
    wav: "audio/wav",
    webm: "audio/webm",
  };
  const videoMimeTypes: Record<string, string> = {
    mkv: "video/x-matroska",
    mp4: "video/mp4",
    webm: "video/webm",
  };
  return mediaType === "audio"
    ? audioMimeTypes[extension ?? ""] ?? "audio/octet-stream"
    : videoMimeTypes[extension ?? ""] ?? "video/octet-stream";
}

export function DownloadManagerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [downloads, setDownloads] = useState<MediaDownload[]>([]);
  const [speeds, setSpeeds] = useState<Record<string, number>>({});
  const [isReady, setIsReady] = useState(false);
  const [wifiOnly, setWifiOnlyState] = useState(false);
  const [managerError, setManagerError] = useState<string | null>(null);
  const itemsRef = useRef<MediaDownload[]>([]);
  const taskRefs = useRef(new Map<string, DownloadTask>());
  const activeIdRef = useRef<string | null>(null);
  const runningRef = useRef(false);
  const wifiOnlyRef = useRef(false);
  const managerErrorRef = useRef<string | null>(null);
  const appIsActiveRef = useRef(AppState.currentState !== "background");
  const persistenceRef = useRef(Promise.resolve());

  const publish = useCallback((items: MediaDownload[]) => {
    itemsRef.current = items;
    setDownloads(items);
  }, []);

  const updateItem = useCallback(
    async (id: string, changes: Partial<MediaDownload>) => {
      const current = itemsRef.current.find((item) => item.id === id);
      if (!current) return;
      const next = { ...current, ...changes, updatedAt: Date.now() };
      publish(itemsRef.current.map((item) => (item.id === id ? next : item)));
      const persistence = persistenceRef.current
        .catch(() => undefined)
        .then(() => saveMediaDownload(next));
      persistenceRef.current = persistence;
      await persistence;
    },
    [publish],
  );

  const pauseActive = useCallback(
    async (id: string) => {
      const task = taskRefs.current.get(id);
      if (!task || task.state !== "active") return;
      await task.pauseAsync();
      const resumeState = task.savable();
      await updateItem(id, { status: "paused", resumeState });
    },
    [updateItem],
  );

  const runQueue = useCallback(async () => {
    if (!isReady || managerErrorRef.current || runningRef.current) return;
    runningRef.current = true;
    try {
      while (true) {
        const item = itemsRef.current
          .filter((download) => download.status === "queued")
          .sort((a, b) => a.createdAt - b.createdAt)[0];
        if (!item) break;
        activeIdRef.current = item.id;

        let task: DownloadTask | null = null;
        let nativeFile: File | null = null;
        try {
          if (wifiOnlyRef.current) {
            const networkState = await Network.getNetworkStateAsync();
            if (networkState.type !== Network.NetworkStateType.WIFI) {
              await updateItem(item.id, {
                status: "paused",
                error:
                  "Waiting for a Wi-Fi connection. Resume when Wi-Fi is available.",
              });
              continue;
            }
          }

          await updateItem(item.id, { status: "preparing", error: null });
          if (!appIsActiveRef.current) {
            await updateItem(item.id, {
              status: "paused",
              error: APP_BACKGROUNDED_MESSAGE,
            });
            continue;
          }
          const freeBytes = Paths.availableDiskSpace;
          if (
            freeBytes >= 0 &&
            freeBytes <
              (item.expectedBytes ?? 0) +
                EXTRA_STORAGE_BYTES
          ) {
            throw new Error("There is not enough free storage for this file.");
          }

          const directory = mediaDirectory();
          directory.create({ intermediates: true, idempotent: true });
          if (item.provider === "youtube") {
            if (!item.formatId) {
              throw new Error(
                "The selected YouTube format is missing. Analyze the video again.",
              );
            }
            await updateItem(item.id, {
              status: "downloading",
              downloadedBytes: 0,
              expectedBytes: null,
            });
            let lastProgressUpdate = 0;
            let previousProgress: { at: number; bytes: number } | null = null;
            const result = await downloadYoutubeVideo(
              item.downloadUrl,
              item.formatId,
              item.id,
              (progress: YoutubeDownloadProgress) => {
                const now = Date.now();
                if (now - lastProgressUpdate < PROGRESS_INTERVAL_MS) return;
                lastProgressUpdate = now;
                if (previousProgress && now > previousProgress.at) {
                  const rate = Math.max(
                    0,
                    ((progress.downloadedBytes - previousProgress.bytes) *
                      1000) /
                      (now - previousProgress.at),
                  );
                  setSpeeds((current) => ({ ...current, [item.id]: rate }));
                }
                previousProgress = {
                  at: now,
                  bytes: progress.downloadedBytes,
                };
                void updateItem(item.id, {
                  status: "downloading",
                  downloadedBytes: progress.downloadedBytes,
                  expectedBytes: progress.expectedBytes,
                }).catch((error: unknown) => {
                  console.error(
                    "Could not save YouTube download progress:",
                    error,
                  );
                });
              },
            );
            nativeFile = new File(result.fileUri);
            if (
              !nativeFile.exists ||
              nativeFile.size <= 0 ||
              nativeFile.size !== result.sizeBytes
            ) {
              throw new Error(
                "The native downloader returned an incomplete media file.",
              );
            }
            await updateItem(item.id, { status: "processing" });
            const originalExtension =
              result.filename.split(".").pop()?.toLowerCase() ?? "";
            const extension = /^[a-z0-9]{2,5}$/.test(originalExtension)
              ? originalExtension
              : item.mediaType === "audio"
                ? "m4a"
                : "mkv";
            const nameWithoutExtension = sanitizeMediaFilename(
              item.filename.replace(/\.[a-z0-9]{2,5}$/i, ""),
            );
            const baseName = `${nameWithoutExtension}.${extension}`;
            const stem = baseName.slice(0, -(extension.length + 1));
            let filename = baseName;
            if (Platform.OS !== "android") {
              const existingNames = new Set(
                directory
                  .list()
                  .filter((entry): entry is File => entry instanceof File)
                  .map((entry) => entry.name.toLowerCase()),
              );
              let suffix = 2;
              while (existingNames.has(filename.toLowerCase())) {
                filename = `${stem} (${suffix++}).${extension}`;
              }
            }
            const mimeType = getMimeType(filename, item.mediaType);
            let storedFile: {
              fileUri: string;
              filename: string;
              sizeBytes: number;
            };
            if (Platform.OS === "android") {
              storedFile = await storeMediaInDownloads(
                nativeFile.uri,
                filename,
                mimeType,
              );
              if (storedFile.sizeBytes !== result.sizeBytes) {
                await deleteMediaFile(storedFile.fileUri);
                throw new Error(
                  "The downloaded media could not be verified in device storage.",
                );
              }
              deleteFileIfPresent(nativeFile);
            } else {
              const finalFile = new File(directory, filename);
              await nativeFile.move(finalFile);
              if (!finalFile.exists || finalFile.size !== result.sizeBytes) {
                throw new Error(
                  "The downloaded media could not be verified in device storage.",
                );
              }
              storedFile = {
                fileUri: finalFile.uri,
                filename: finalFile.name,
                sizeBytes: finalFile.size,
              };
            }
            if (storedFile.sizeBytes !== result.sizeBytes) {
              throw new Error(
                "The downloaded media could not be verified in device storage.",
              );
            }
            await updateItem(item.id, {
              filename: storedFile.filename,
              mimeType,
              status: "completed",
              downloadedBytes: storedFile.sizeBytes,
              expectedBytes: storedFile.sizeBytes,
              fileUri: storedFile.fileUri,
              error: null,
            });
            continue;
          }
          const temporaryFile = getTemporaryFile(item.id);
          let lastProgressUpdate = 0;
          let responseTotalBytes = item.expectedBytes;
          let previousProgress: { at: number; bytes: number } | null = null;
          const onProgress = (progress: {
            bytesWritten: number;
            totalBytes: number;
          }) => {
            const now = Date.now();
            if (
              now - lastProgressUpdate < PROGRESS_INTERVAL_MS &&
              progress.totalBytes !== progress.bytesWritten
            )
              return;
            lastProgressUpdate = now;
            if (progress.totalBytes > 0)
              responseTotalBytes = progress.totalBytes;
            if (previousProgress && now > previousProgress.at) {
              const rate = Math.max(
                0,
                ((progress.bytesWritten - previousProgress.bytes) * 1000) /
                  (now - previousProgress.at),
              );
              setSpeeds((current) => ({ ...current, [item.id]: rate }));
            }
            previousProgress = { at: now, bytes: progress.bytesWritten };
            void updateItem(item.id, {
              status: "downloading",
              downloadedBytes: progress.bytesWritten,
              expectedBytes:
                progress.totalBytes > 0
                  ? progress.totalBytes
                  : item.expectedBytes,
            }).catch((error: unknown) => {
              console.error("Could not save media download progress:", error);
            });
          };

          task = item.resumeState
            ? restoreDirectDownloadTask(item.resumeState, onProgress)
            : createDirectDownloadTask(
                item.downloadUrl,
                temporaryFile,
                onProgress,
              );
          taskRefs.current.set(item.id, task);
          if (!appIsActiveRef.current) {
            await updateItem(item.id, {
              status: "paused",
              error: APP_BACKGROUNDED_MESSAGE,
            });
            continue;
          }
          await updateItem(item.id, { status: "downloading", error: null });
          const downloadedFile = item.resumeState
            ? await task.resumeAsync()
            : await task.downloadAsync();

          const latest = itemsRef.current.find(
            (download) => download.id === item.id,
          );
          if (
            !downloadedFile ||
            latest?.status === "paused" ||
            latest?.status === "cancelled"
          ) {
            continue;
          }
          await updateItem(item.id, { status: "processing" });
          if (!downloadedFile.exists || downloadedFile.size <= 0) {
            throw new Error("The server returned an empty or incomplete file.");
          }
          if (
            responseTotalBytes !== null &&
            downloadedFile.size !== responseTotalBytes
          ) {
            throw new Error(
              "The downloaded file size did not match the server response.",
            );
          }

          let filename = item.filename;
          if (Platform.OS !== "android") {
            const existingNames = new Set(
              directory
                .list()
                .filter(
                  (entry): entry is File =>
                    entry instanceof File && entry.name !== temporaryFile.name,
                )
                .map((entry) => entry.name.toLowerCase()),
            );
            const dot = filename.lastIndexOf(".");
            const stem = dot > 0 ? filename.slice(0, dot) : filename;
            const extension = dot > 0 ? filename.slice(dot) : "";
            let suffix = 2;
            while (existingNames.has(filename.toLowerCase())) {
              filename = `${stem} (${suffix++})${extension}`;
            }
          }

          const downloadedSize = downloadedFile.size;
          let fileUri: string;
          let finalSize: number;
          if (Platform.OS === "android") {
            const storedFile = await storeMediaInDownloads(
              downloadedFile.uri,
              filename,
              item.mimeType,
            );
            filename = storedFile.filename;
            fileUri = storedFile.fileUri;
            finalSize = storedFile.sizeBytes;
            if (finalSize !== downloadedSize) {
              await deleteMediaFile(fileUri);
              throw new Error(
                "The completed file could not be verified in storage.",
              );
            }
            deleteFileIfPresent(downloadedFile);
          } else {
            const finalFile = new File(directory, filename);
            await downloadedFile.move(finalFile);
            if (!finalFile.exists || finalFile.size <= 0) {
              throw new Error(
                "The completed file could not be verified in storage.",
              );
            }
            fileUri = finalFile.uri;
            finalSize = finalFile.size;
          }
          if (finalSize <= 0 || finalSize !== downloadedSize) {
            throw new Error(
              "The completed file could not be verified in storage.",
            );
          }
          await updateItem(item.id, {
            filename,
            status: "completed",
            downloadedBytes: finalSize,
            expectedBytes: finalSize,
            fileUri,
            resumeState: null,
            error: null,
          });
        } catch (error) {
          if (nativeFile?.exists) deleteFileIfPresent(nativeFile);
          const latest = itemsRef.current.find(
            (download) => download.id === item.id,
          );
          if (latest?.status !== "paused" && latest?.status !== "cancelled") {
            deleteFileIfPresent(getTemporaryFile(item.id));
            await updateItem(item.id, {
              status: "failed",
              resumeState: null,
              error: getErrorMessage(error),
            });
          }
        } finally {
          setSpeeds((current) => ({ ...current, [item.id]: 0 }));
          taskRefs.current.delete(item.id);
          task?.release();
          if (activeIdRef.current === item.id) activeIdRef.current = null;
        }
      }
    } catch (error) {
      const message = getErrorMessage(error);
      console.error("Media download queue stopped unexpectedly:", error);
      managerErrorRef.current = message;
      setManagerError(message);
    } finally {
      runningRef.current = false;
      if (
        !managerErrorRef.current &&
        itemsRef.current.some((item) => item.status === "queued")
      ) {
        setTimeout(() => void runQueue(), 0);
      }
    }
  }, [isReady, updateItem]);

  useEffect(() => {
    let active = true;
    void (async () => {
      await getMediaDatabase();
      const [stored, storedWifiOnly] = await Promise.all([
        listMediaDownloads(),
        AsyncStorage.getItem(WIFI_ONLY_KEY),
      ]);
      if (!active) return;
      const reconciled = await Promise.all(
        stored.map(async (item) => {
          if (
            item.status === "downloading" ||
            item.status === "preparing" ||
            item.status === "processing"
          ) {
            if (item.resumeState) {
              const paused = { ...item, status: "paused" as const };
              await saveMediaDownload(paused);
              return paused;
            }
            const interrupted = {
              ...item,
              status: "failed" as const,
              error: "The app closed before this download could be resumed.",
            };
            deleteFileIfPresent(getTemporaryFile(item.id));
            await saveMediaDownload(interrupted);
            return interrupted;
          }
          if (item.status === "completed" && item.fileUri) {
            const info = await getMediaFileInfo(item.fileUri);
            if (!info.exists) {
              const missing = {
                ...item,
                status: "failed" as const,
                fileUri: null,
                error: "The downloaded file is missing.",
              };
              await saveMediaDownload(missing);
              return missing;
            }
            if (Platform.OS === "android" && !item.fileUri.startsWith("content://")) {
              const storedFile = await storeMediaInDownloads(
                item.fileUri,
                item.filename,
                item.mimeType,
              );
              await deleteMediaFile(item.fileUri);
              const migrated = {
                ...item,
                fileUri: storedFile.fileUri,
                filename: storedFile.filename,
                downloadedBytes: storedFile.sizeBytes,
                expectedBytes: storedFile.sizeBytes,
                updatedAt: Date.now(),
              };
              await saveMediaDownload(migrated);
              return migrated;
            }
            if (
              Platform.OS === "ios" &&
              item.fileUri.startsWith(legacyMediaDirectory().uri)
            ) {
              const directory = mediaDirectory();
              directory.create({ intermediates: true, idempotent: true });
              const legacyFile = new File(item.fileUri);
              const migratedFile = new File(
                directory,
                `${item.id}-${item.filename}`,
              );
              await legacyFile.move(migratedFile);
              const migrated = {
                ...item,
                fileUri: migratedFile.uri,
                updatedAt: Date.now(),
              };
              await saveMediaDownload(migrated);
              return migrated;
            }
          }
          return item;
        }),
      );
      wifiOnlyRef.current = storedWifiOnly === "true";
      setWifiOnlyState(wifiOnlyRef.current);
      publish(reconciled);
      setIsReady(true);
    })().catch((error: unknown) => {
      console.error("Failed to initialize media downloads:", error);
      if (active) {
        const message = getErrorMessage(error);
        managerErrorRef.current = message;
        setManagerError(message);
        setIsReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, [publish]);

  useEffect(() => {
    if (isReady) void runQueue();
  }, [isReady, runQueue]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      appIsActiveRef.current = state === "active";
      if (state !== "active" && activeIdRef.current) {
        void pauseActive(activeIdRef.current).catch((error: unknown) => {
          console.error(
            "Could not pause media download while app is backgrounded:",
            error,
          );
        });
      }
    });
    return () => subscription.remove();
  }, [pauseActive]);

  const enqueue = useCallback(
    async ({ url, filename }: DownloadInput) => {
      const validation = normalizeMediaUrl(url);
      if (validation.kind === "youtube") {
        throw new Error(
          "YouTube videos cannot be downloaded here. Open the official YouTube app to watch this video.",
        );
      }
      if (validation.kind !== "direct") {
        throw new Error(
          "Enter a valid HTTPS link to a directly downloadable media file.",
        );
      }
      const duplicate = itemsRef.current.find(
        (item) =>
          item.sourceUrl === validation.url &&
          [
            "queued",
            "preparing",
            "downloading",
            "paused",
            "processing",
            "completed",
          ].includes(item.status),
      );
      if (duplicate) {
        throw new Error(
          `This link is already in your downloads as “${duplicate.filename}”.`,
        );
      }

      const metadata = await inspectDirectMediaUrl(validation.url);
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const sourceName =
        filename?.trim() || metadata.filename || filenameFromUrl(metadata.url);
      const safeName = withExtension(
        sanitizeMediaFilename(sourceName),
        metadata.mimeType,
      );
      const item: MediaDownload = {
        id,
        provider: "direct",
        formatId: null,
        sourceUrl: validation.url,
        downloadUrl: metadata.url,
        filename: safeName,
        mimeType: metadata.mimeType,
        mediaType: metadata.mimeType.startsWith("audio/") ? "audio" : "video",
        expectedBytes: metadata.sizeBytes,
        downloadedBytes: 0,
        status: "queued",
        fileUri: null,
        resumeState: null,
        error: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        lastPosition: 0,
      };
      await saveMediaDownload(item);
      publish([item, ...itemsRef.current]);
      void runQueue();
    },
    [publish, runQueue],
  );

  const enqueueYoutube = useCallback(
    async ({ url, formatId, title, mediaType }: YoutubeDownloadInput) => {
      const validation = normalizeMediaUrl(url);
      if (validation.kind !== "youtube") {
        throw new Error("Enter a valid YouTube video URL.");
      }
      if (!/^[A-Za-z0-9_.-]+$/.test(formatId)) {
        throw new Error("The selected YouTube format is invalid.");
      }
      const duplicate = itemsRef.current.find(
        (item) =>
          item.provider === "youtube" &&
          item.sourceUrl === validation.url &&
          [
            "queued",
            "preparing",
            "downloading",
            "paused",
            "processing",
            "completed",
          ].includes(item.status),
      );
      if (duplicate) {
        throw new Error(
          `This video is already in your downloads as “${duplicate.filename}”.`,
        );
      }
      const id = `youtube-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const safeTitle = sanitizeMediaFilename(title);
      const item: MediaDownload = {
        id,
        provider: "youtube",
        formatId,
        sourceUrl: validation.url,
        downloadUrl: validation.url,
        filename: safeTitle,
        mimeType: mediaType === "audio" ? "audio/mp4" : "video/x-matroska",
        mediaType,
        expectedBytes: null,
        downloadedBytes: 0,
        status: "queued",
        fileUri: null,
        resumeState: null,
        error: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        lastPosition: 0,
      };
      await saveMediaDownload(item);
      publish([item, ...itemsRef.current]);
      void runQueue();
    },
    [publish, runQueue],
  );

  const pause = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (item?.provider === "youtube") {
        throw new Error("Pausing YouTube downloads is not supported yet.");
      }
      await pauseActive(id);
    },
    [pauseActive],
  );

  const resume = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item || item.status !== "paused") return;
      await updateItem(id, { status: "queued", error: null });
      void runQueue();
    },
    [runQueue, updateItem],
  );

  const cancel = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item) return;
      if (item.provider === "youtube" && isActive(item.status)) {
        throw new Error("Cancelling an active YouTube download is not supported yet.");
      }
      taskRefs.current.get(id)?.cancel();
      deleteFileIfPresent(getTemporaryFile(id));
      await updateItem(id, {
        status: "cancelled",
        downloadedBytes: 0,
        resumeState: null,
        error: null,
      });
    },
    [updateItem],
  );

  const retry = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item || !["failed", "cancelled"].includes(item.status)) return;
      await updateItem(id, {
        status: "queued",
        downloadedBytes: 0,
        fileUri: null,
        resumeState: null,
        error: null,
      });
      void runQueue();
    },
    [runQueue, updateItem],
  );

  const remove = useCallback(
    async (id: string, deleteFile = false) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item || isActive(item.status)) return;
      if (item.fileUri && (deleteFile || Platform.OS === "ios")) {
        await deleteMediaFile(item.fileUri);
      }
      await removeMediaDownload(id);
      publish(itemsRef.current.filter((download) => download.id !== id));
    },
    [publish],
  );

  const rename = useCallback(
    async (id: string, name: string) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item || item.status !== "completed" || !item.fileUri) {
        throw new Error("Only completed downloads can be renamed.");
      }
      const safeName = sanitizeMediaFilename(name);
      const finalName = withExtension(safeName, item.mimeType);
      const renamed = await renameMediaFile(item.fileUri, finalName);
      await updateItem(id, {
        filename: renamed.filename,
        fileUri: renamed.fileUri,
      });
    },
    [updateItem],
  );

  const clearHistory = useCallback(async () => {
    if (Platform.OS === "ios") {
      const historicalFiles = itemsRef.current.filter(
        (item) =>
          ["completed", "failed", "cancelled"].includes(item.status) &&
          item.fileUri,
      );
      for (const item of historicalFiles) {
        if (item.fileUri) await deleteMediaFile(item.fileUri);
      }
    }
    await clearMediaDownloadHistory();
    publish(
      itemsRef.current.filter(
        (item) =>
          isActive(item.status) ||
          item.status === "queued" ||
          item.status === "paused",
      ),
    );
  }, [publish]);

  const setLastPosition = useCallback(
    async (id: string, position: number) => {
      if (!Number.isFinite(position) || position < 0) return;
      await updateItem(id, { lastPosition: position });
    },
    [updateItem],
  );

  const setWifiOnly = useCallback(async (enabled: boolean) => {
    const previous = wifiOnlyRef.current;
    wifiOnlyRef.current = enabled;
    setWifiOnlyState(enabled);
    try {
      await AsyncStorage.setItem(WIFI_ONLY_KEY, String(enabled));
    } catch (error) {
      wifiOnlyRef.current = previous;
      setWifiOnlyState(previous);
      throw error;
    }
  }, []);

  const value = useMemo<DownloadManagerValue>(
    () => ({
      downloads,
      speeds,
      isReady,
      error: managerError,
      wifiOnly,
      setWifiOnly,
      enqueue,
      enqueueYoutube,
      pause,
      resume,
      cancel,
      retry,
      delete: remove,
      rename,
      clearHistory,
      setLastPosition,
    }),
    [
      downloads,
      speeds,
      isReady,
      managerError,
      wifiOnly,
      setWifiOnly,
      enqueue,
      enqueueYoutube,
      pause,
      resume,
      cancel,
      retry,
      remove,
      rename,
      clearHistory,
      setLastPosition,
    ],
  );

  return (
    <DownloadManagerContext.Provider value={value}>
      {children}
    </DownloadManagerContext.Provider>
  );
}

export function useDownloadManager(): DownloadManagerValue {
  const context = useContext(DownloadManagerContext);
  if (!context) {
    throw new Error(
      "useDownloadManager must be used inside DownloadManagerProvider",
    );
  }
  return context;
}
