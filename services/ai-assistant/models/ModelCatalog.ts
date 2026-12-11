import catalog from "@/data/ai-assistant/modelCatalog.json";

export type AiModelCatalogEntry = {
  id: string;
  name: string;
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
  recommendedMemoryMb: number;
  supportedLanguages: string[];
  toolCalling: boolean;
  runtimeRequirements: string;
  candidate: boolean;
};

export const AI_MODEL_CATALOG = catalog as AiModelCatalogEntry[];

export function getCatalogEntry(id: string): AiModelCatalogEntry | undefined {
  return AI_MODEL_CATALOG.find((entry) => entry.id === id);
}
