import { describeSizeMismatch } from "@/utils/ai-assistant/formatFileSize";
import { File, FileMode } from "expo-file-system";
import { hasGgufHeader } from "./GgufHeader";

export type ModelValidationResult = {
  sizeBytes: number;
  checksumSha256: string;
};

export async function validateModelFile(
  file: File,
  expectedChecksum?: string,
  expectedSize?: number,
  requireGgufExtension = true,
): Promise<ModelValidationResult> {
  if (!file.exists) {
    throw new Error("The model file does not exist.");
  }
  if (
    requireGgufExtension &&
    !file.name.toLowerCase().endsWith(".gguf")
  ) {
    throw new Error("The selected file is not a GGUF model.");
  }
  if (file.size <= 0) {
    throw new Error("The model file is empty.");
  }
  if (expectedSize !== undefined && file.size !== expectedSize) {
    throw new Error(describeSizeMismatch(expectedSize, file.size));
  }
  const handle = file.open(FileMode.ReadOnly);
  try {
    if (!hasGgufHeader(handle.readBytesSync(4))) {
      throw new Error("The selected file is not a valid GGUF model.");
    }
  } finally {
    handle.close();
  }
  const checksumSha256 = await file.digest("SHA-256");
  if (
    expectedChecksum &&
    checksumSha256.toLowerCase() !== expectedChecksum.toLowerCase()
  ) {
    throw new Error("The model checksum does not match.");
  }
  return { sizeBytes: file.size, checksumSha256 };
}
