import type { AiModelRecord } from "@/utils/ai-assistant/types";
import { getAiDatabase } from "./aiDatabase";

type ModelRow = {
  id: string;
  name: string;
  local_path: string | null;
  quantization: string;
  file_size: number;
  checksum_sha256: string | null;
  status: AiModelRecord["status"];
  error: string | null;
  created_at: number;
  updated_at: number;
};

function mapModel(row: ModelRow): AiModelRecord {
  return {
    id: row.id,
    name: row.name,
    localPath: row.local_path,
    quantization: row.quantization,
    fileSize: row.file_size,
    checksumSha256: row.checksum_sha256,
    status: row.status,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function upsertModel(model: AiModelRecord): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync(
    `INSERT INTO ai_models
      (id, name, local_path, quantization, file_size, checksum_sha256,
       status, error, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       local_path = excluded.local_path,
       quantization = excluded.quantization,
       file_size = excluded.file_size,
       checksum_sha256 = excluded.checksum_sha256,
       status = excluded.status,
       error = excluded.error,
       updated_at = excluded.updated_at`,
    model.id,
    model.name,
    model.localPath,
    model.quantization,
    model.fileSize,
    model.checksumSha256,
    model.status,
    model.error,
    model.createdAt,
    model.updatedAt,
  );
}

export async function listModels(): Promise<AiModelRecord[]> {
  const database = await getAiDatabase();
  const rows = await database.getAllAsync<ModelRow>(
    `SELECT id, name, local_path, quantization, file_size,
      checksum_sha256, status, error, created_at, updated_at
     FROM ai_models ORDER BY updated_at DESC`,
  );
  return rows.map(mapModel);
}

export async function deleteModel(id: string): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync("DELETE FROM ai_models WHERE id = ?", id);
}
