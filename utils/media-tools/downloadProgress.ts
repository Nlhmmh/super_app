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
