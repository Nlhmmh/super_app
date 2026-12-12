export function getNextQueuedDownload<
  T extends { status: string; createdAt: number },
>(downloads: readonly T[]): T | undefined {
  let next: T | undefined;
  for (const download of downloads) {
    if (
      download.status === "queued" &&
      (!next || download.createdAt < next.createdAt)
    ) {
      next = download;
    }
  }
  return next;
}
