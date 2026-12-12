import {
  Directory,
  DownloadTask,
  File,
  Paths,
  type DownloadPauseState,
} from "expo-file-system";
import { getInfoAsync } from "expo-file-system/legacy";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Network from "expo-network";
import type {
  AiModelRecord,
  AiModelStatus,
} from "@/utils/ai-assistant/types";
import {
  deleteModel,
  listModels,
  upsertModel,
} from "../persistence/ModelRepository";
import {
  getCatalogEntry,
  type AiModelCatalogEntry,
} from "./ModelCatalog";
import { validateModelFile } from "./ModelValidator";

export async function modelFileExists(path: string): Promise<boolean> {
  const info = await getInfoAsync(path);
  return info.exists && !info.isDirectory;
}

export type ModelDownloadProgress = {
  modelId: string;
  downloadedBytes: number;
  totalBytes: number;
  bytesPerSecond: number;
  estimatedSecondsRemaining: number | null;
};

type ModelManagerCallbacks = {
  onProgress?: (progress: ModelDownloadProgress) => void;
  onStatusChange?: (model: AiModelRecord) => void;
};

const MODELS_DIRECTORY = new Directory(Paths.document, "ai-assistant", "models");
const DOWNLOAD_STATE_KEY = "ai-assistant.model-download.v1";

type PersistedDownload = {
  modelId: string;
  state: DownloadPauseState;
};

function parsePersistedDownload(value: string): PersistedDownload {
  const parsed: unknown = JSON.parse(value);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("modelId" in parsed) ||
    !("state" in parsed)
  ) {
    throw new Error("Saved model download state is invalid.");
  }
  const state = parsed.state;
  if (
    typeof parsed.modelId !== "string" ||
    typeof state !== "object" ||
    state === null ||
    !("url" in state) ||
    !("fileUri" in state) ||
    !("isDirectory" in state) ||
    !("resumeData" in state) ||
    typeof state.url !== "string" ||
    typeof state.fileUri !== "string" ||
    typeof state.isDirectory !== "boolean" ||
    typeof state.resumeData !== "string"
  ) {
    throw new Error("Saved model download state is invalid.");
  }
  return {
    modelId: parsed.modelId,
    state: {
      url: state.url,
      fileUri: state.fileUri,
      isDirectory: state.isDirectory,
      resumeData: state.resumeData,
    },
  };
}

function createRecord(
  entry: AiModelCatalogEntry,
  status: AiModelStatus,
  overrides: Partial<AiModelRecord> = {},
): AiModelRecord {
  const now = Date.now();
  return {
    id: entry.id,
    name: entry.name,
    localPath: null,
    quantization: entry.quantization,
    fileSize: entry.fileSize,
    checksumSha256: entry.checksumSha256,
    status,
    error: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export class ModelManager {
  private downloadTask: DownloadTask | null = null;
  private currentModelId: string | null = null;
  private cancelRequested = false;
  private progressSample: { bytes: number; timestamp: number } | null = null;

  constructor(private readonly callbacks: ModelManagerCallbacks = {}) {}

  async list(): Promise<AiModelRecord[]> {
    const records = await listModels();
    const saved = await AsyncStorage.getItem(DOWNLOAD_STATE_KEY);
    let persisted: PersistedDownload | null = null;
    if (saved) {
      try {
        persisted = parsePersistedDownload(saved);
      } catch (error) {
        console.error("Saved model download state is invalid:", error);
        await AsyncStorage.removeItem(DOWNLOAD_STATE_KEY);
      }
    }
    for (const record of records) {
      if (
        (record.status === "installed" || record.status === "ready") &&
        record.localPath &&
        !(await modelFileExists(record.localPath))
      ) {
        await this.updateRecord(record, "failed", {
          localPath: null,
          error: "The installed model file is missing.",
        });
        continue;
      }
      if (record.status !== "downloading" && record.status !== "paused") continue;
      const partialFile = new File(MODELS_DIRECTORY, `${record.id}.part`);
      const entry = getCatalogEntry(record.id);
      const state =
        persisted && typeof persisted.state === "object"
          ? persisted.state
          : null;
      const resumable =
        persisted?.modelId === record.id &&
        entry?.downloadUrl === state?.url &&
        partialFile.uri === state?.fileUri &&
        state?.isDirectory === false &&
        Boolean(state?.resumeData);
      if (resumable && partialFile.exists) {
        if (record.status !== "paused") await this.updateRecord(record, "paused");
      } else {
        if (partialFile.exists) partialFile.delete();
        await AsyncStorage.removeItem(DOWNLOAD_STATE_KEY);
        await this.updateRecord(record, "failed", {
          error: "The download was interrupted and must be restarted.",
        });
      }
    }
    return listModels();
  }

  async download(
    modelId: string,
    options: { wifiOnly?: boolean } = {},
  ): Promise<AiModelRecord> {
    const entry = getCatalogEntry(modelId);
    if (!entry) throw new Error("The requested model is not in the catalog.");
    if (this.downloadTask) {
      throw new Error("Another model download is in progress.");
    }
    if (options.wifiOnly) {
      const networkState = await Network.getNetworkStateAsync();
      if (networkState.type !== Network.NetworkStateType.WIFI) {
        throw new Error("Connect to Wi-Fi before downloading this model.");
      }
    }
    if (Paths.availableDiskSpace < entry.fileSize) {
      throw new Error("There is not enough available storage for this model.");
    }

    MODELS_DIRECTORY.create({ intermediates: true, idempotent: true });
    const temporaryFile = new File(
      MODELS_DIRECTORY,
      `${entry.id}.part`,
    );
    if (temporaryFile.exists) temporaryFile.delete();

    let record = createRecord(entry, "downloading");
    await this.saveRecord(record);
    this.currentModelId = modelId;
    this.cancelRequested = false;
    this.progressSample = null;
    this.downloadTask = new DownloadTask(entry.downloadUrl, temporaryFile, {
      sessionType: "foreground",
      onProgress: ({ bytesWritten, totalBytes }) =>
        this.reportProgress(modelId, bytesWritten, totalBytes),
    });

    try {
      const downloaded = await this.downloadTask.downloadAsync();
      if (!downloaded && this.downloadTask.state === "paused") {
        await this.persistPausedDownload(modelId, this.downloadTask);
        return this.updateRecord(record, "paused");
      }
      if (!downloaded) throw new Error("The model download was interrupted.");
      return await this.installDownloadedFile(record, downloaded, entry);
    } catch (error) {
      if (this.cancelRequested) {
        await this.removeDownloadFiles(modelId);
        return record;
      }
      if (temporaryFile.exists) temporaryFile.delete();
      await AsyncStorage.removeItem(DOWNLOAD_STATE_KEY);
      const message =
        error instanceof Error ? error.message : "Model download failed.";
      record = await this.updateRecord(record, "failed", {
        error: message,
      });
      throw error;
    } finally {
      this.downloadTask?.release();
      this.downloadTask = null;
      this.currentModelId = null;
      this.cancelRequested = false;
    }
  }

  async pause(): Promise<void> {
    const task = this.downloadTask;
    const modelId = this.currentModelId;
    if (!task || !modelId || task.state !== "active") return;
    await task.pauseAsync();
    await this.persistPausedDownload(modelId, task);
  }

  async resume(modelId: string): Promise<AiModelRecord> {
    const entry = getCatalogEntry(modelId);
    if (!entry) throw new Error("The requested model is not in the catalog.");
    const saved = await AsyncStorage.getItem(DOWNLOAD_STATE_KEY);
    if (!saved) throw new Error("No paused model download is available.");
    let persisted: PersistedDownload;
    try {
      persisted = parsePersistedDownload(saved);
    } catch (error) {
      await this.removeDownloadFiles(modelId);
      const record = (await listModels()).find((item) => item.id === modelId);
      if (record && (record.status === "paused" || record.status === "downloading")) {
        await this.updateRecord(record, "failed", {
          error: "The saved download state is invalid. Restart the download.",
        });
      }
      throw error;
    }
    if (persisted.modelId !== modelId) {
      throw new Error("The paused download belongs to a different model.");
    }
    if (this.downloadTask) {
      throw new Error("Another model download is in progress.");
    }
    const temporaryFile = new File(MODELS_DIRECTORY, `${entry.id}.part`);
    if (
      persisted.state.url !== entry.downloadUrl ||
      persisted.state.fileUri !== temporaryFile.uri ||
      persisted.state.isDirectory ||
      !persisted.state.resumeData
    ) {
      await AsyncStorage.removeItem(DOWNLOAD_STATE_KEY);
      throw new Error("The saved download cannot be resumed safely.");
    }
    this.downloadTask = DownloadTask.fromSavable(persisted.state, {
      sessionType: "foreground",
      onProgress: ({ bytesWritten, totalBytes }) =>
        this.reportProgress(modelId, bytesWritten, totalBytes),
    });
    this.currentModelId = modelId;
    this.cancelRequested = false;
    this.progressSample = null;
    let record =
      (await listModels()).find((model) => model.id === modelId) ??
      createRecord(entry, "paused");
    record = await this.updateRecord(record, "downloading");
    try {
      const downloaded = await this.downloadTask.resumeAsync();
      if (!downloaded && this.downloadTask.state === "paused") {
        await this.persistPausedDownload(modelId, this.downloadTask);
        return this.updateRecord(record, "paused");
      }
      if (!downloaded) throw new Error("The model download was interrupted.");
      return await this.installDownloadedFile(record, downloaded, entry);
    } catch (error) {
      if (this.cancelRequested) {
        await this.removeDownloadFiles(modelId);
        return record;
      }
      if (temporaryFile.exists) temporaryFile.delete();
      await AsyncStorage.removeItem(DOWNLOAD_STATE_KEY);
      record = await this.updateRecord(record, "failed", {
        error: error instanceof Error ? error.message : "Model download failed.",
      });
      throw error;
    } finally {
      this.downloadTask?.release();
      this.downloadTask = null;
      this.currentModelId = null;
      this.cancelRequested = false;
    }
  }

  async cancel(modelId: string): Promise<void> {
    if (this.currentModelId && this.currentModelId !== modelId) {
      throw new Error("The active download belongs to a different model.");
    }
    this.cancelRequested = true;
    const activeTask = this.downloadTask?.state === "active";
    this.downloadTask?.cancel();
    if (activeTask) {
      await AsyncStorage.removeItem(DOWNLOAD_STATE_KEY);
      await deleteModel(modelId);
      return;
    }
    await this.removeDownloadFiles(modelId);
    await deleteModel(modelId);
  }

  async importFromUri(
    sourceUri: string,
    modelId: string,
  ): Promise<AiModelRecord> {
    const entry = getCatalogEntry(modelId);
    if (!entry) throw new Error("The requested model is not in the catalog.");
    const source = new File(sourceUri);
    const validation = await validateModelFile(
      source,
      entry.checksumSha256,
      entry.fileSize,
    );
    MODELS_DIRECTORY.create({ intermediates: true, idempotent: true });
    const destination = new File(MODELS_DIRECTORY, `${entry.id}.gguf`);
    if (destination.exists) destination.delete();
    source.copy(destination);
    return this.updateRecord(
      createRecord(entry, "installed", {
        localPath: destination.uri,
        fileSize: validation.sizeBytes,
      }),
      "installed",
    );
  }

  async importCustomFromUri(
    sourceUri: string,
    fileName?: string,
  ): Promise<AiModelRecord> {
    const source = new File(sourceUri);
    const sourceName = fileName ?? source.name;
    if (!sourceName.toLowerCase().endsWith(".gguf")) {
      throw new Error("Choose a file with the .gguf extension.");
    }
    const name = sourceName.replace(/\.gguf$/i, "").trim() || "Custom GGUF";
    const validation = await validateModelFile(source, undefined, undefined, false);
    const existing = (await listModels()).find(
      (model) => model.checksumSha256 === validation.checksumSha256,
    );
    if (existing) {
      throw new Error(`This GGUF is already installed as “${existing.name}”.`);
    }
    MODELS_DIRECTORY.create({ intermediates: true, idempotent: true });
    const id = `custom-${validation.checksumSha256.slice(0, 16)}`;
    const destination = new File(MODELS_DIRECTORY, `${id}.gguf`);
    source.move(destination);
    const now = Date.now();
    const record: AiModelRecord = {
      id,
      name,
      localPath: destination.uri,
      quantization: "Unknown",
      fileSize: validation.sizeBytes,
      checksumSha256: validation.checksumSha256,
      status: "installed",
      error: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.saveRecord(record);
    return record;
  }

  async delete(modelId: string): Promise<void> {
    const models = await listModels();
    const model = models.find((item) => item.id === modelId);
    if (model?.localPath) {
      const file = new File(model.localPath);
      if (file.exists) file.delete();
    }
    await deleteModel(modelId);
  }

  private async persistPausedDownload(
    modelId: string,
    task: DownloadTask,
  ): Promise<void> {
    const state = task.savable();
    if (!state.resumeData) {
      throw new Error("The download paused before resumable data was available.");
    }
    await AsyncStorage.setItem(
      DOWNLOAD_STATE_KEY,
      JSON.stringify({ modelId, state } satisfies PersistedDownload),
    );
    const model = (await listModels()).find((item) => item.id === modelId);
    if (model) await this.updateRecord(model, "paused");
  }

  private reportProgress(
    modelId: string,
    downloadedBytes: number,
    totalBytes: number,
  ): void {
    const now = Date.now();
    const previous = this.progressSample;
    const elapsedSeconds = previous ? (now - previous.timestamp) / 1000 : 0;
    const bytesPerSecond =
      previous && elapsedSeconds > 0 && downloadedBytes >= previous.bytes
        ? (downloadedBytes - previous.bytes) / elapsedSeconds
        : 0;
    if (!previous || elapsedSeconds >= 1) {
      this.progressSample = { bytes: downloadedBytes, timestamp: now };
    }
    this.callbacks.onProgress?.({
      modelId,
      downloadedBytes,
      totalBytes,
      bytesPerSecond,
      estimatedSecondsRemaining:
        bytesPerSecond > 0 && totalBytes > downloadedBytes
          ? (totalBytes - downloadedBytes) / bytesPerSecond
          : null,
    });
  }

  private async installDownloadedFile(
    record: AiModelRecord,
    downloaded: File,
    entry: AiModelCatalogEntry,
  ): Promise<AiModelRecord> {
    record = await this.updateRecord(record, "validating");
    const validation = await validateModelFile(
      downloaded,
      entry.checksumSha256,
      entry.fileSize,
      false,
    );
    const finalFile = new File(MODELS_DIRECTORY, `${entry.id}.gguf`);
    if (finalFile.exists) finalFile.delete();
    downloaded.move(finalFile);
    await AsyncStorage.removeItem(DOWNLOAD_STATE_KEY);
    return this.updateRecord(record, "installed", {
      localPath: finalFile.uri,
      fileSize: validation.sizeBytes,
    });
  }

  private async removeDownloadFiles(modelId: string): Promise<void> {
    const temporaryFile = new File(MODELS_DIRECTORY, `${modelId}.part`);
    if (temporaryFile.exists) temporaryFile.delete();
    await AsyncStorage.removeItem(DOWNLOAD_STATE_KEY);
  }

  private async saveRecord(record: AiModelRecord): Promise<void> {
    await upsertModel(record);
    this.callbacks.onStatusChange?.(record);
  }

  private async updateRecord(
    record: AiModelRecord,
    status: AiModelStatus,
    overrides: Partial<AiModelRecord> = {},
  ): Promise<AiModelRecord> {
    const next = {
      ...record,
      ...overrides,
      status,
      error: overrides.error ?? null,
      updatedAt: Date.now(),
    };
    await this.saveRecord(next);
    return next;
  }
}
