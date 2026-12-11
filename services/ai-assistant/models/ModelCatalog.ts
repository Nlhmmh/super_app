import catalog from "@/data/ai-assistant/modelCatalog.json";

export const AI_MODEL_CATALOG_VERSION = catalog.version;
export type AiModelCatalogEntry = {
  id: string;
  name: string;
  originalName?: string;
  filename: string;
  family: string;
  description: string;
  parameterCount: string;
  quantization: string;
  fileSize: number;
  downloadUrl: string;
  repositoryUrl: string;
  checksumSha256: string;
  license: string;
  contextLength: number;
  defaultContextLength: number;
  defaultMaxOutputTokens: number;
  recommendedMemoryMb: number;
  supportedLanguages: string[];
  toolCalling: boolean;
  runtimeRequirements: string;
  candidate: boolean;
};

export const AI_MODEL_CATALOG = catalog.models.map((entry) => ({
  ...entry,
  filename: decodeURIComponent(
    entry.downloadUrl.split("?")[0].split("/").pop() ?? `${entry.id}.gguf`,
  ),
})) as AiModelCatalogEntry[];

export function getCatalogEntry(id: string): AiModelCatalogEntry | undefined {
  return AI_MODEL_CATALOG.find((entry) => entry.id === id);
}
