import { DownloadTask, File, type DownloadPauseState } from "expo-file-system";
import {
  isSupportedMediaMimeType,
  normalizeMediaUrl,
} from "@/utils/media-tools/urlValidator";

export type DirectMediaMetadata = {
  url: string;
  mimeType: string;
  sizeBytes: number | null;
  filename: string | null;
};

export async function inspectDirectMediaUrl(
  input: string,
): Promise<DirectMediaMetadata> {
  const normalized = normalizeMediaUrl(input);
  if (normalized.kind === "youtube") {
    throw new Error(
      "YouTube videos must be watched in the official YouTube app.",
    );
  }
  if (normalized.kind !== "direct") {
    throw new Error(
      "Enter a valid HTTPS link to a directly downloadable media file.",
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(normalized.url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
    });
    const resolved = normalizeMediaUrl(response.url || normalized.url);
    if (!response.ok || resolved.kind !== "direct") {
      throw new Error(
        "The media server did not provide a supported HTTPS file.",
      );
    }

    const mimeType =
      response.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase() ?? "";
    if (!isSupportedMediaMimeType(mimeType)) {
      throw new Error(
        "This link does not identify a directly downloadable audio or video file.",
      );
    }

    const sizeHeader = response.headers.get("content-length");
    const parsedSize = sizeHeader ? Number(sizeHeader) : NaN;
    const disposition = response.headers.get("content-disposition");
    const filename =
      disposition
        ?.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i)?.[1]
        ?.replace(/"$/, "") ?? null;
    return {
      url: resolved.url,
      mimeType,
      sizeBytes:
        Number.isSafeInteger(parsedSize) && parsedSize > 0 ? parsedSize : null,
      filename,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("The media server took too long to respond.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function createDirectDownloadTask(
  url: string,
  destination: File,
  onProgress: (progress: { bytesWritten: number; totalBytes: number }) => void,
): DownloadTask {
  return File.createDownloadTask(url, destination, {
    sessionType: "foreground",
    onProgress,
  });
}

export function restoreDirectDownloadTask(
  state: DownloadPauseState,
  onProgress: (progress: { bytesWritten: number; totalBytes: number }) => void,
): DownloadTask {
  return DownloadTask.fromSavable(state, { onProgress });
}
