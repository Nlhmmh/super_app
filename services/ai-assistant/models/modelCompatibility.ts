import type { AiModelCatalogEntry } from "./ModelCatalog";

export function hasInsufficientModelStorage(
  fileSize: number,
  available: number,
): boolean {
  return Number.isFinite(available) && available >= 0 && available < fileSize;
}

export function getModelCompatibility(
  entry: Pick<AiModelCatalogEntry, "fileSize" | "recommendedMemoryMb">,
  totalMemory: number | null,
  availableStorage: number,
  architectures: string[] | null,
): "recommended" | "resourceIntensive" | "incompatible" | "unknown" {
  if (hasInsufficientModelStorage(entry.fileSize, availableStorage))
    return "incompatible";
  if (architectures?.length) {
    const supported = architectures.some((architecture) => {
      const normalized = architecture.toLowerCase();
      return (
        normalized.includes("arm64") ||
        normalized.includes("aarch64") ||
        normalized.includes("x86-64") ||
        normalized.includes("x86_64")
      );
    });
    if (!supported) return "incompatible";
  }
  if (
    totalMemory === null ||
    !Number.isFinite(totalMemory) ||
    totalMemory <= 0 ||
    !architectures?.length ||
    !Number.isFinite(availableStorage) ||
    availableStorage < 0
  )
    return "unknown";
  const memoryMb = totalMemory / (1024 * 1024);
  if (memoryMb >= entry.recommendedMemoryMb * 1.25) return "recommended";
  return "resourceIntensive";
}
