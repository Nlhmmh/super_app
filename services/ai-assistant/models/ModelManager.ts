import {
  Directory,
  DownloadTask,
  File,
  Paths,
} from "expo-file-system";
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

export type ModelDownloadProgress = {
  modelId: string;
  downloadedBytes: number;
  totalBytes: number;
};

type ModelManagerCallbacks = {
  onProgress?: (progress: ModelDownloadProgress) => void;
  onStatusChange?: (model: AiModelRecord) => void;
};

const MODELS_DIRECTORY = new Directory(Paths.document, "ai-assistant", "models");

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

  constructor(private readonly callbacks: ModelManagerCallbacks = {}) {}

  async list(): Promise<AiModelRecord[]> {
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

    MODELS_DIRECTORY.create({ intermediates: true, idempotent: true });
    const temporaryFile = new File(
      MODELS_DIRECTORY,
      `${entry.id}.download`,
    );
    const finalFile = new File(MODELS_DIRECTORY, `${entry.id}.gguf`);
    if (temporaryFile.exists) temporaryFile.delete();

    let record = createRecord(entry, "downloading");
    await this.saveRecord(record);
    const controller = new AbortController();
    this.downloadTask = new DownloadTask(entry.downloadUrl, temporaryFile, {
      sessionType: "foreground",
      signal: controller.signal,
      onProgress: ({ bytesWritten, totalBytes }) => {
        this.callbacks.onProgress?.({
          modelId,
          downloadedBytes: bytesWritten,
          totalBytes,
        });
      },
    });

    try {
      const downloaded = await this.downloadTask.downloadAsync();
      if (!downloaded) throw new Error("The model download was interrupted.");
      record = await this.updateRecord(record, "validating");
      const validation = await validateModelFile(
        downloaded,
        entry.checksumSha256,
        entry.fileSize,
        false,
      );
      if (finalFile.exists) finalFile.delete();
      downloaded.move(finalFile);
      record = await this.updateRecord(record, "installed", {
        localPath: finalFile.uri,
        fileSize: validation.sizeBytes,
      });
      return record;
    } catch (error) {
      if (temporaryFile.exists) temporaryFile.delete();
      const message =
        error instanceof Error ? error.message : "Model download failed.";
      record = await this.updateRecord(record, "failed", {
        error: message,
      });
      throw error;
    } finally {
      this.downloadTask?.release();
      this.downloadTask = null;
    }
  }

  pause(): void {
    if (!this.downloadTask) return;
    this.downloadTask.pause();
  }

  async resume(modelId: string): Promise<AiModelRecord> {
    if (!this.downloadTask) {
      throw new Error("No paused model download is available.");
    }
    const entry = getCatalogEntry(modelId);
    if (!entry) throw new Error("The requested model is not in the catalog.");
    const record = await this.updateRecord(
      createRecord(entry, "downloading"),
      "downloading",
    );
    const downloaded = await this.downloadTask.resumeAsync();
    if (!downloaded) throw new Error("The model download remained paused.");
    const validation = await validateModelFile(
      downloaded,
      entry.checksumSha256,
      entry.fileSize,
      false,
    );
    const finalFile = new File(MODELS_DIRECTORY, `${entry.id}.gguf`);
    if (finalFile.exists) finalFile.delete();
    downloaded.move(finalFile);
    return this.updateRecord(record, "installed", {
      localPath: finalFile.uri,
      fileSize: validation.sizeBytes,
    });
  }

  cancel(): void {
    this.downloadTask?.cancel();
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

  async delete(modelId: string): Promise<void> {
    const models = await listModels();
    const model = models.find((item) => item.id === modelId);
    if (model?.localPath) {
      const file = new File(model.localPath);
      if (file.exists) file.delete();
    }
    await deleteModel(modelId);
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
