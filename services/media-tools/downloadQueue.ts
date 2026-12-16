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

export function isActiveDownloadStatus(status: string): boolean {
  return (
    status === "preparing" ||
    status === "downloading" ||
    status === "processing" ||
    status === "finalizing" ||
    status === "recovering"
  );
}

export function recoverInterruptedDownload<
  T extends { status: string; resumeState: unknown; error: string | null },
>(item: T) {
  if (!isActiveDownloadStatus(item.status)) {
    return null;
  }
  if (item.resumeState) {
    return {
      item: { ...item, status: "paused" as const },
      discardPartial: false,
    };
  }
  return {
    item: {
      ...item,
      status: "failed" as const,
      error: "The app closed before this download could be resumed.",
    },
    discardPartial: true,
  };
}
