/**
 * Human-readable duration for remaining-time labels, e.g. "45s", "1m 15s",
 * "2h 3m". Zero-valued lower units are omitted; invalid/negative input is "0s".
 */
export function formatRemainingDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0s";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (secs > 0) parts.push(`${secs}s`);
  return parts.length > 0 ? parts.join(" ") : "0s";
}

export function getDownloadProgressRatio(
  downloadedBytes: number,
  expectedBytes: number | null,
): number | null {
  if (
    !Number.isFinite(downloadedBytes) ||
    downloadedBytes < 0 ||
    expectedBytes === null ||
    !Number.isFinite(expectedBytes) ||
    expectedBytes <= 0
  ) {
    return null;
  }
  return Math.min(1, downloadedBytes / expectedBytes);
}
