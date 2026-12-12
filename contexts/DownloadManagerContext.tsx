import { APP_BACKGROUNDED_MESSAGE } from "@/services/media-tools/providers/downloadLifecycle";
import { runDirectDownload } from "@/services/media-tools/providers/runDirectDownload";
import { runYoutubeDownload } from "@/services/media-tools/providers/runYoutubeDownload";
import {
  getNextQueuedDownload,
  isActiveDownloadStatus,
  recoverInterruptedDownload,
} from "@/services/media-tools/downloadQueue";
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
  clearMediaDownloadHistory,
  getMediaDatabase,
  listMediaDownloads,
  removeMediaDownload,
  saveMediaDownload,
  type MediaDownload,
} from "@/services/media-tools/mediaDatabase";
import { inspectDirectMediaUrl } from "@/services/media-tools/providers/DirectDownloadProvider";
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
const EXTRA_STORAGE_BYTES = 16 * 1024 * 1024;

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
        const item = getNextQueuedDownload(itemsRef.current);
        if (!item) break;
        activeIdRef.current = item.id;

        const lifecycle = {
          update: (changes: Partial<MediaDownload>) =>
            updateItem(item.id, changes),
          isDownloading: () =>
            itemsRef.current.some(
              (download) =>
                download.id === item.id && download.status === "downloading",
            ),
          setSpeed: (speed: number) =>
            setSpeeds((current) => ({ ...current, [item.id]: speed })),
          canContinue: () => {
            const latest = itemsRef.current.find(
              (download) => download.id === item.id,
            );
            return (
              !!latest &&
              latest.status !== "paused" &&
              latest.status !== "cancelled"
            );
          },
        };
        try {
          if (wifiOnlyRef.current) {
            const networkState = await Network.getNetworkStateAsync();
            if (!lifecycle.canContinue()) continue;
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
          if (!lifecycle.canContinue()) continue;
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
            freeBytes < (item.expectedBytes ?? 0) + EXTRA_STORAGE_BYTES
          ) {
            throw new Error("There is not enough free storage for this file.");
          }

          const directory = mediaDirectory();
          directory.create({ intermediates: true, idempotent: true });
          if (item.provider === "youtube") {
            await runYoutubeDownload(item, directory, lifecycle);
          } else {
            await runDirectDownload(
              item,
              directory,
              getTemporaryFile(item.id),
              {
                ...lifecycle,
                registerTask: (task) => taskRefs.current.set(item.id, task),
                isAppActive: () => appIsActiveRef.current,
              },
            );
          }
        } catch (error) {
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
          const task = taskRefs.current.get(item.id);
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
          const recovery = recoverInterruptedDownload(item);
          if (recovery) {
            if (recovery.discardPartial)
              deleteFileIfPresent(getTemporaryFile(item.id));
            await saveMediaDownload(recovery.item);
            return recovery.item;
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
            if (
              Platform.OS === "android" &&
              !item.fileUri.startsWith("content://")
            ) {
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
      if (item.provider === "youtube" && isActiveDownloadStatus(item.status)) {
        throw new Error(
          "Cancelling an active YouTube download is not supported yet.",
        );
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
      if (!item || isActiveDownloadStatus(item.status)) return;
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
          isActiveDownloadStatus(item.status) ||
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
