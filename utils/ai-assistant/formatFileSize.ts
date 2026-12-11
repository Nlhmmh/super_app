/**
 * Formats a byte count the way model publishers (e.g. Hugging Face) do:
 * decimal SI units (1000-based), so a catalog size of 484219808 bytes
 * displays as "484 MB" everywhere instead of the binary "462 MB" produced
 * by dividing by 1024 * 1024. Keeping one formatter for catalog entries,
 * installed records and validation errors avoids them disagreeing.
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(0)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(0)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

/**
 * Formats a catalog RAM recommendation. Catalog values are stored in MiB
 * (2048, 6144, 16384, …) matching how device RAM is marketed, so this
 * divides by 1024: 6144 → "6 GB RAM".
 */
export function formatRecommendedMemory(recommendedMemoryMb: number): string {
  if (!Number.isFinite(recommendedMemoryMb) || recommendedMemoryMb <= 0) {
    return "";
  }
  if (recommendedMemoryMb < 1024) return `${recommendedMemoryMb} MB RAM`;
  const gb = recommendedMemoryMb / 1024;
  return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB RAM`;
}

/** Human-readable explanation for a catalog size mismatch, with both sizes. */
export function describeSizeMismatch(
  expectedBytes: number,
  actualBytes: number,
): string {
  return (
    `Model file size does not match the catalog ` +
    `(expected ${expectedBytes} bytes / ${formatFileSize(expectedBytes)}, ` +
    `got ${actualBytes} bytes / ${formatFileSize(actualBytes)}). ` +
    `The download may be incomplete, or this is a different model file — please retry or re-import the correct file.`
  );
}
