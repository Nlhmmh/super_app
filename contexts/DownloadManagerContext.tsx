import { APP_BACKGROUNDED_MESSAGE } from "@/services/media-tools/providers/downloadLifecycle";
import { runDirectDownload } from "@/services/media-tools/providers/runDirectDownload";
import { runYoutubeDownload } from "@/services/media-tools/providers/runYoutubeDownload";
import {
  cancelNativeDownload,
  configureNativeDownloads,
  enqueueNativeDownload,
  getNativeDownload,
  getNativeDownloads,
  isNativeDownloadManagerAvailable,
  onNativeDownloadChanged,
  pauseNativeDownload,
  reconcileNativeDownloads,
  removeNativeDownloadJob,
  removeTerminalNativeDownloadJobs,
  retryNativeDownload,
  resumeNativeDownload,
  type NativeDownloadJob,
} from "@/modules/media-downloader/src";
import {
  mergeNativeJob,
  nativeJobToMediaDownload,
} from "@/utils/media-tools/downloadState";
import { applyHistoryClear } from "@/utils/media-tools/downloadsView";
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
import * as Notifications from "expo-notifications";
import { useTranslation } from "react-i18next";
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

export type MediaDownloadSettings = {
  progressNotifications: boolean;
  completionNotifications: boolean;
  failureNotifications: boolean;
  autoRecover: boolean;
  backgroundEnabled: boolean;
  maxRetries: number;
};

const DEFAULT_DOWNLOAD_SETTINGS: MediaDownloadSettings = {
  progressNotifications: true,
  completionNotifications: true,
  failureNotifications: true,
  autoRecover: true,
  backgroundEnabled: true,
  maxRetries: 3,
};

const DOWNLOAD_SETTINGS_KEY = "media-tools.download-settings";

/** Android uses the authoritative native manager; other platforms keep the JS queue. */
const NATIVE_DOWNLOADS_AVAILABLE =
  Platform.OS === "android" && isNativeDownloadManagerAvailable();

function parseDownloadSettings(raw: string | null): MediaDownloadSettings {
  if (!raw) return DEFAULT_DOWNLOAD_SETTINGS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return DEFAULT_DOWNLOAD_SETTINGS;
    }
    const record = parsed as Record<string, unknown>;
    const bool = (key: keyof MediaDownloadSettings, fallback: boolean) =>
      typeof record[key] === "boolean" ? (record[key] as boolean) : fallback;
    const retries = record.maxRetries;
    return {
      progressNotifications: bool("progressNotifications", true),
      completionNotifications: bool("completionNotifications", true),
      failureNotifications: bool("failureNotifications", true),
      autoRecover: bool("autoRecover", true),
      backgroundEnabled: bool("backgroundEnabled", true),
      maxRetries:
        typeof retries === "number" && Number.isFinite(retries)
          ? Math.min(10, Math.max(0, Math.floor(retries)))
          : 3,
    };
  } catch {
    return DEFAULT_DOWNLOAD_SETTINGS;
  }
}

type DownloadManagerValue = {
  downloads: MediaDownload[];
  speeds: Record<string, number>;
  isReady: boolean;
  error: string | null;
  wifiOnly: boolean;
  setWifiOnly: (enabled: boolean) => Promise<void>;
  downloadSettings: MediaDownloadSettings;
  updateDownloadSettings: (
    patch: Partial<MediaDownloadSettings>,
  ) => Promise<void>;
  enqueue: (input: DownloadInput) => Promise<void>;
  enqueueYoutube: (input: YoutubeDownloadInput) => Promise<void>;
  pause: (id: string) => Promise<void>;
  resume: (id: string) => Promise<void>;
  cancel: (id: string) => Promise<void>;
  retry: (id: string) => Promise<void>;
  delete: (id: string, deleteFile?: boolean) => Promise<void>;
  rename: (id: string, name: string) => Promise<void>;
  /**
   * Removes one record from History only: a completed download is hidden
   * (its file stays in the Library); a failed/cancelled record is deleted.
   */
  removeFromHistory: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  /** True when the Android native manager owns execution (capability flags apply). */
  nativeManaged: boolean;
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
  const { i18n } = useTranslation();
  const [downloadSettings, setDownloadSettings] =
    useState<MediaDownloadSettings>(DEFAULT_DOWNLOAD_SETTINGS);
  const downloadSettingsRef = useRef<MediaDownloadSettings>(
    DEFAULT_DOWNLOAD_SETTINGS,
  );
  // Language captured for the one-time native initialization.
  const initialLanguageRef = useRef(i18n.language);

  const publish = useCallback((items: MediaDownload[]) => {
    // Dedupe by id (first occurrence wins): a native job-changed event can
    // apply a job before its enqueue promise resolves and prepends it again,
    // which would otherwise render duplicate list keys.
    const seen = new Set<string>();
    const unique = items.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    itemsRef.current = unique;
    setDownloads(unique);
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

  // ---- Native manager synchronization (Android) ----
  // The native manager owns execution. These helpers only mirror its snapshots
  // into the presentation/library database and React state. Stopping them
  // (unmount/background) never stops native work.

  const applyNativeJobs = useCallback(
    (jobs: readonly NativeDownloadJob[]) => {
      if (jobs.length === 0) return;
      const byId = new Map(itemsRef.current.map((item) => [item.id, item]));
      for (const job of jobs) {
        const existing = byId.get(job.id);
        const merged = existing
          ? mergeNativeJob(existing, job)
          : nativeJobToMediaDownload(job);
        byId.set(job.id, merged);
        const persistence = persistenceRef.current
          .catch(() => undefined)
          .then(() => saveMediaDownload(merged));
        persistenceRef.current = persistence;
        void persistence.catch((error: unknown) => {
          console.error("Could not persist native download snapshot:", error);
        });
        setSpeeds((current) => ({
          ...current,
          [job.id]: job.speedBytesPerSecond ?? 0,
        }));
      }
      const next = [...byId.values()].sort(
        (a, b) => b.createdAt - a.createdAt,
      );
      publish(next);
    },
    [publish],
  );

  const applyNativeJob = useCallback(
    (job: NativeDownloadJob) => applyNativeJobs([job]),
    [applyNativeJobs],
  );

  const refreshNativeDownloads = useCallback(async () => {
    if (!NATIVE_DOWNLOADS_AVAILABLE) return;
    try {
      const jobs = await reconcileNativeDownloads();
      applyNativeJobs(jobs);
    } catch (error) {
      console.error("Could not reconcile native downloads:", error);
      try {
        applyNativeJobs(await getNativeDownloads());
      } catch (fallbackError) {
        console.error("Could not load native downloads:", fallbackError);
      }
    }
  }, [applyNativeJobs]);

  /**
   * Android 13+ requires the runtime POST_NOTIFICATIONS permission; without it
   * the system suppresses every download notification (progress, completion,
   * failure) even though the channels exist. Request it at the user-initiated
   * enqueue/settings moments — never at startup. Denial is not fatal: native
   * downloads and the foreground service still run, they just stay silent.
   */
  const ensureNotificationPermission = useCallback(async () => {
    if (Platform.OS !== "android") return;
    if (Number(Platform.Version) < 33) return;
    try {
      const current = await Notifications.getPermissionsAsync();
      const granted =
        current.granted === true ||
        (current as { status?: string }).status === "granted";
      if (!granted) {
        await Notifications.requestPermissionsAsync();
      }
    } catch (error) {
      console.error("Could not request notification permission:", error);
    }
  }, []);

  const configureNative = useCallback(
    async (patch?: Partial<MediaDownloadSettings> & { wifiOnly?: boolean }) => {
      if (!NATIVE_DOWNLOADS_AVAILABLE) return;
      const settings = downloadSettingsRef.current;
      await configureNativeDownloads({
        wifiOnly: patch?.wifiOnly ?? wifiOnlyRef.current,
        progressNotifications:
          patch?.progressNotifications ?? settings.progressNotifications,
        completionNotifications:
          patch?.completionNotifications ?? settings.completionNotifications,
        failureNotifications:
          patch?.failureNotifications ?? settings.failureNotifications,
        autoRecover: patch?.autoRecover ?? settings.autoRecover,
        backgroundEnabled:
          patch?.backgroundEnabled ?? settings.backgroundEnabled,
        maxRetries: patch?.maxRetries ?? settings.maxRetries,
        language: i18n.language,
      });
    },
    [i18n.language],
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
      const [stored, storedWifiOnly, storedSettings] = await Promise.all([
        listMediaDownloads(),
        AsyncStorage.getItem(WIFI_ONLY_KEY),
        AsyncStorage.getItem(DOWNLOAD_SETTINGS_KEY),
      ]);
      if (!active) return;
      const settings = parseDownloadSettings(storedSettings);
      downloadSettingsRef.current = settings;
      setDownloadSettings(settings);
      wifiOnlyRef.current = storedWifiOnly === "true";
      setWifiOnlyState(wifiOnlyRef.current);

      if (NATIVE_DOWNLOADS_AVAILABLE) {
        // Native manager is authoritative. Migrate legacy presentation records
        // that have no native job (written by the old JS queue) by enqueueing
        // them natively; completed records stay library-only and are verified.
        await configureNativeDownloads({
          wifiOnly: wifiOnlyRef.current,
          progressNotifications: settings.progressNotifications,
          completionNotifications: settings.completionNotifications,
          failureNotifications: settings.failureNotifications,
          autoRecover: settings.autoRecover,
          backgroundEnabled: settings.backgroundEnabled,
          maxRetries: settings.maxRetries,
          language: initialLanguageRef.current,
        }).catch((error: unknown) => {
          console.error("Could not configure native downloads:", error);
        });
        let nativeJobs: NativeDownloadJob[] = [];
        try {
          nativeJobs = await reconcileNativeDownloads();
        } catch (error) {
          console.error("Could not reconcile native downloads:", error);
          nativeJobs = await getNativeDownloads().catch(() => []);
        }
        const nativeIds = new Set(nativeJobs.map((job) => job.id));
        const verified: MediaDownload[] = [];
        for (const item of stored) {
          if (nativeIds.has(item.id)) {
            verified.push(item);
            continue;
          }
          if (item.status === "completed") {
            if (item.fileUri) {
              const info = await getMediaFileInfo(item.fileUri).catch(() => ({
                exists: false,
                sizeBytes: 0,
              }));
              if (!info.exists) {
                const missing: MediaDownload = {
                  ...item,
                  status: "failed",
                  fileUri: null,
                  error: "The downloaded file is missing.",
                  historyHidden: false,
                };
                await saveMediaDownload(missing);
                verified.push(missing);
                continue;
              }
            }
            verified.push(item);
            continue;
          }
          if (
            item.status === "queued" ||
            item.status === "preparing" ||
            item.status === "downloading" ||
            item.status === "paused" ||
            item.status === "processing" ||
            item.status === "waiting_for_network" ||
            item.status === "interrupted" ||
            item.status === "recovering" ||
            item.status === "finalizing"
          ) {
            try {
              const job = await enqueueNativeDownload({
                id: item.id,
                provider: item.provider,
                formatId: item.formatId,
                sourceUrl: item.sourceUrl,
                downloadUrl: item.downloadUrl,
                filename: item.filename,
                mimeType: item.mimeType,
                mediaType: item.mediaType,
                expectedBytes: item.expectedBytes,
                startPaused: item.status === "paused",
              });
              nativeJobs = [...nativeJobs, job];
              nativeIds.add(job.id);
              verified.push(item);
            } catch (error) {
              console.error("Could not migrate legacy download:", error);
              verified.push(
                item.status === "paused"
                  ? item
                  : { ...item, status: "failed" as const, error: getErrorMessage(error) },
              );
            }
            continue;
          }
          verified.push(item);
        }
        if (!active) return;
        publish(verified);
        applyNativeJobs(nativeJobs);
        setIsReady(true);
        return;
      }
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
                historyHidden: false,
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
  }, [publish, applyNativeJobs]);

  useEffect(() => {
    if (!NATIVE_DOWNLOADS_AVAILABLE || !isReady) return;
    // Keep native notification language in sync with the app language.
    void configureNative().catch((error: unknown) => {
      console.error("Could not update native download language:", error);
    });
  }, [configureNative, isReady]);

  useEffect(() => {
    if (isReady && !NATIVE_DOWNLOADS_AVAILABLE) void runQueue();
  }, [isReady, runQueue]);

  // One native subscription for the provider lifetime. Unsubscribing on
  // unmount never stops native work; the next snapshot reconcile resyncs.
  useEffect(() => {
    if (!NATIVE_DOWNLOADS_AVAILABLE) return;
    const subscription = onNativeDownloadChanged(applyNativeJob);
    return () => subscription?.remove();
  }, [applyNativeJob]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      appIsActiveRef.current = state === "active";
      if (NATIVE_DOWNLOADS_AVAILABLE) {
        // Native downloads continue in the background; foregrounding only
        // reconciles the authoritative snapshot.
        if (state === "active") void refreshNativeDownloads();
        return;
      }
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
  }, [pauseActive, refreshNativeDownloads]);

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
            "waiting_for_network",
            "interrupted",
            "recovering",
            "finalizing",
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
      if (NATIVE_DOWNLOADS_AVAILABLE) {
        await ensureNotificationPermission();
        const job = await enqueueNativeDownload({
          id,
          provider: "direct",
          sourceUrl: validation.url,
          downloadUrl: metadata.url,
          filename: safeName,
          mimeType: metadata.mimeType,
          mediaType: metadata.mimeType.startsWith("audio/") ? "audio" : "video",
          expectedBytes: metadata.sizeBytes,
        });
        const record = nativeJobToMediaDownload(job);
        await saveMediaDownload(record);
        publish([record, ...itemsRef.current]);
        return;
      }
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
        errorCode: null,
        etag: null,
        lastModified: null,
        retryCount: 0,
        nextRetryAt: null,
        resumeSupported: false,
        completedAt: null,
        canPause: false,
        canResume: false,
        canCancel: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        lastPosition: 0,
        historyHidden: false,
      };
      await saveMediaDownload(item);
      publish([item, ...itemsRef.current]);
      void runQueue();
    },
    [publish, runQueue, ensureNotificationPermission],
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
            "waiting_for_network",
            "interrupted",
            "recovering",
            "finalizing",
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
      if (NATIVE_DOWNLOADS_AVAILABLE) {
        await ensureNotificationPermission();
        const job = await enqueueNativeDownload({
          id,
          provider: "youtube",
          formatId,
          sourceUrl: validation.url,
          downloadUrl: validation.url,
          filename: safeTitle,
          mimeType: mediaType === "audio" ? "audio/mp4" : "video/x-matroska",
          mediaType,
          expectedBytes: null,
        });
        const record = nativeJobToMediaDownload(job);
        await saveMediaDownload(record);
        publish([record, ...itemsRef.current]);
        return;
      }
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
        errorCode: null,
        etag: null,
        lastModified: null,
        retryCount: 0,
        nextRetryAt: null,
        resumeSupported: false,
        completedAt: null,
        canPause: false,
        canResume: false,
        canCancel: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        lastPosition: 0,
        historyHidden: false,
      };
      await saveMediaDownload(item);
      publish([item, ...itemsRef.current]);
      void runQueue();
    },
    [publish, runQueue, ensureNotificationPermission],
  );

  const runNativeCommand = useCallback(
    async (
      command: (id: string) => Promise<NativeDownloadJob | null>,
      id: string,
    ) => {
      try {
        const job = await command(id);
        if (job) applyNativeJob(job);
      } catch (error) {
        console.error("Native download command failed:", error);
        await refreshNativeDownloads();
        throw error;
      }
    },
    [applyNativeJob, refreshNativeDownloads],
  );

  /** Recreates a native job for a legacy presentation record (retry/resume). */
  const ensureNativeJob = useCallback(
    async (item: MediaDownload): Promise<NativeDownloadJob> => {
      return enqueueNativeDownload({
        id: item.id,
        provider: item.provider,
        formatId: item.formatId,
        sourceUrl: item.sourceUrl,
        downloadUrl: item.downloadUrl,
        filename: item.filename,
        mimeType: item.mimeType,
        mediaType: item.mediaType,
        expectedBytes: item.expectedBytes,
        etag: item.etag,
        lastModified: item.lastModified,
      });
    },
    [],
  );

  const pause = useCallback(
    async (id: string) => {
      if (NATIVE_DOWNLOADS_AVAILABLE) {
        await runNativeCommand(pauseNativeDownload, id);
        return;
      }
      const item = itemsRef.current.find((download) => download.id === id);
      if (item?.provider === "youtube") {
        throw new Error("Pausing YouTube downloads is not supported yet.");
      }
      await pauseActive(id);
    },
    [pauseActive, runNativeCommand],
  );

  const resume = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item) return;
      if (NATIVE_DOWNLOADS_AVAILABLE) {
        if (item.status === "paused" || item.status === "waiting_for_network") {
          try {
            await runNativeCommand(resumeNativeDownload, id);
          } catch {
            const job = await ensureNativeJob(item);
            applyNativeJob(job);
          }
        } else if (
          item.status === "interrupted" ||
          item.status === "recovering"
        ) {
          await runNativeCommand(resumeNativeDownload, id);
        }
        return;
      }
      if (item.status !== "paused") return;
      await updateItem(id, { status: "queued", error: null });
      void runQueue();
    },
    [applyNativeJob, ensureNativeJob, runNativeCommand, runQueue, updateItem],
  );

  const cancel = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item) return;
      if (NATIVE_DOWNLOADS_AVAILABLE) {
        await runNativeCommand(cancelNativeDownload, id);
        return;
      }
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
    [runNativeCommand, updateItem],
  );

  const retry = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item || !["failed", "cancelled"].includes(item.status)) return;
      if (NATIVE_DOWNLOADS_AVAILABLE) {
        const existing = await getNativeDownload(id).catch(() => null);
        if (existing) {
          await runNativeCommand(retryNativeDownload, id);
        } else {
          // Legacy record with no native job: recreate it natively.
          const job = await ensureNativeJob(item);
          applyNativeJob(job);
        }
        return;
      }
      await updateItem(id, {
        status: "queued",
        downloadedBytes: 0,
        fileUri: null,
        resumeState: null,
        error: null,
      });
      void runQueue();
    },
    [
      applyNativeJob,
      ensureNativeJob,
      runNativeCommand,
      runQueue,
      updateItem,
    ],
  );

  const remove = useCallback(
    async (id: string, deleteFile = false) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item || isActiveDownloadStatus(item.status)) return;
      if (item.fileUri && (deleteFile || Platform.OS === "ios")) {
        await deleteMediaFile(item.fileUri);
      }
      await removeMediaDownload(id);
      if (NATIVE_DOWNLOADS_AVAILABLE) {
        await removeNativeDownloadJob(id).catch((error: unknown) => {
          console.error("Could not remove native download job:", error);
        });
      }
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

  const removeFromHistory = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((download) => download.id === id);
      if (!item) return;
      if (item.status === "completed" && item.fileUri) {
        // History and Library are independent: hide the record only.
        await updateItem(id, { historyHidden: true });
        return;
      }
      if (item.status === "failed" || item.status === "cancelled") {
        await remove(id);
      }
    },
    [remove, updateItem],
  );

  const clearHistory = useCallback(async () => {
    // Clearing history never deletes media files or hides them from the
    // Library, and never touches outstanding jobs (see applyHistoryClear).
    await clearMediaDownloadHistory();
    if (NATIVE_DOWNLOADS_AVAILABLE) {
      // Native cleanup removes terminal job records and partial files only;
      // published media is owned by MediaStore and is not deleted here.
      await removeTerminalNativeDownloadJobs().catch((error: unknown) => {
        console.error("Could not clear native download history:", error);
      });
    }
    publish(applyHistoryClear(itemsRef.current));
  }, [publish]);

  const setLastPosition = useCallback(
    async (id: string, position: number) => {
      if (!Number.isFinite(position) || position < 0) return;
      await updateItem(id, { lastPosition: position });
    },
    [updateItem],
  );

  const setWifiOnly = useCallback(
    async (enabled: boolean) => {
      const previous = wifiOnlyRef.current;
      wifiOnlyRef.current = enabled;
      setWifiOnlyState(enabled);
      try {
        await AsyncStorage.setItem(WIFI_ONLY_KEY, String(enabled));
        await configureNative({ wifiOnly: enabled });
        if (NATIVE_DOWNLOADS_AVAILABLE && enabled === false) {
          await refreshNativeDownloads();
        }
      } catch (error) {
        wifiOnlyRef.current = previous;
        setWifiOnlyState(previous);
        throw error;
      }
    },
    [configureNative, refreshNativeDownloads],
  );

  const updateDownloadSettings = useCallback(
    async (patch: Partial<MediaDownloadSettings>) => {
      const previous = downloadSettingsRef.current;
      const next = { ...previous, ...patch };
      downloadSettingsRef.current = next;
      setDownloadSettings(next);
      try {
        await AsyncStorage.setItem(
          DOWNLOAD_SETTINGS_KEY,
          JSON.stringify(next),
        );
        if (
          patch.progressNotifications === true ||
          patch.completionNotifications === true ||
          patch.failureNotifications === true
        ) {
          await ensureNotificationPermission();
        }
        await configureNative(next);
      } catch (error) {
        downloadSettingsRef.current = previous;
        setDownloadSettings(previous);
        throw error;
      }
    },
    [configureNative, ensureNotificationPermission],
  );

  const value = useMemo<DownloadManagerValue>(
    () => ({
      downloads,
      speeds,
      isReady,
      error: managerError,
      wifiOnly,
      setWifiOnly,
      downloadSettings,
      updateDownloadSettings,
      enqueue,
      enqueueYoutube,
      pause,
      resume,
      cancel,
      retry,
      delete: remove,
      rename,
      removeFromHistory,
      clearHistory,
      nativeManaged: NATIVE_DOWNLOADS_AVAILABLE,
      setLastPosition,
    }),
    [
      downloads,
      speeds,
      isReady,
      managerError,
      wifiOnly,
      setWifiOnly,
      downloadSettings,
      updateDownloadSettings,
      enqueue,
      enqueueYoutube,
      pause,
      resume,
      cancel,
      retry,
      remove,
      rename,
      removeFromHistory,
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
