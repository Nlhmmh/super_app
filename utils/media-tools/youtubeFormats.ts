import type { YoutubeFormat } from "@/modules/media-downloader/src";

export function getYoutubeFormats(
  formats: YoutubeFormat[],
  mediaType: "video" | "audio",
): YoutubeFormat[] {
  const available = formats.filter((format) =>
    mediaType === "video"
      ? format.videoCodec !== null && format.videoCodec !== "none"
      : format.audioCodec !== null &&
        format.audioCodec !== "none" &&
        (format.videoCodec === null || format.videoCodec === "none"),
  );
  return available.sort((left, right) =>
    mediaType === "video"
      ? (right.height ?? 0) - (left.height ?? 0)
      : (right.audioBitrate ?? 0) - (left.audioBitrate ?? 0),
  );
}

export function getRecommendedYoutubeFormat(
  formats: YoutubeFormat[],
  mediaType: "video" | "audio",
): YoutubeFormat | null {
  const available = getYoutubeFormats(formats, mediaType);
  if (mediaType === "video") {
    return (
      available.find((format) => format.height !== null && format.height <= 720) ??
      available[available.length - 1] ??
      null
    );
  }
  return (
    available.find(
      (format) => format.audioBitrate !== null && format.audioBitrate <= 128,
    ) ??
    available[available.length - 1] ??
    null
  );
}
