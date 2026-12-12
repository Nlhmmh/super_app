import type { AudioTrack } from "@/contexts";
import { isUnknownArtist } from "../../../utils/musicMetadata.ts";

export const MAX_RESULTS = 10;
export const DURATION_TOLERANCE_MS = 5000;
type RecordingResult = {
  score?: unknown;
  title?: unknown;
  length?: unknown;
  "artist-credit"?: unknown;
  releases?: unknown;
};

export type SearchResponse = {
  count?: unknown;
  recordings?: unknown;
};

export type ArtistCandidate = {
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  durationMs?: number;
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const getHttpsUrl = (value: unknown) =>
  typeof value === "string" && value.startsWith("https://") ? value : undefined;

export const normalizeText = (value: string) =>
  value.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");

export const normalizeRecordingTitle = (value: string) =>
  normalizeText(value).replace(/\bfeat(?:uring)?\./g, "feat");

const MEDIA_SUFFIX_PATTERN =
  /\s*[\[(]?\s*(?:official(?:\s+(?:music\s+)?(?:video|mv|audio|lyrics?))?|music\s+video|lyrics?(?:\s+video)?|visuali[sz]er|premium\s+content|(?:480|720|1080|1440|2160)p|4k|hd|mv)(?:[.!])?\s*[\])]?\s*$/i;

const cleanFilenameTitle = (value: string) => {
  let title = value.replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  title = title.replace(/\s*[-–—]\s*mc$/i, "").trim();
  title = title.replace(/\b(feat(?:uring)?\.?)\s*[-–—]\s*/gi, "$1 ");
  title = title.replace(/\s*\(\d+\)\s*$/, "").trim();

  while (MEDIA_SUFFIX_PATTERN.test(title)) {
    const cleanedTitle = title.replace(MEDIA_SUFFIX_PATTERN, "").trim();
    if (cleanedTitle === title) break;
    title = cleanedTitle;
  }

  return title.replace(/^[\s._-]+|[\s._-]+$/g, "").trim();
};

const splitArtistAndTitle = (value: string) => {
  let parentheses = 0;
  let brackets = 0;
  let braces = 0;
  for (let index = 1; index < value.length - 1; index += 1) {
    const character = value[index];
    if (
      parentheses === 0 &&
      brackets === 0 &&
      braces === 0 &&
      (character === "-" || character === "–" || character === "—") &&
      value[index - 1].trim() === "" &&
      value[index + 1].trim() === ""
    ) {
      return {
        artist: value.slice(0, index).trim(),
        title: value.slice(index + 1).trim(),
      };
    }

    if (character === "(") parentheses += 1;
    else if (character === ")") parentheses = Math.max(0, parentheses - 1);
    else if (character === "[") brackets += 1;
    else if (character === "]") brackets = Math.max(0, brackets - 1);
    else if (character === "{") braces += 1;
    else if (character === "}") braces = Math.max(0, braces - 1);
  }
  return null;
};

export const getRecordingSearchInfo = (track: AudioTrack) => {
  const rawTitle = track.title?.trim() ?? "";
  const filenameParts = rawTitle
    .split(/_{2,}/)
    .map(cleanFilenameTitle)
    .filter(Boolean);

  if (filenameParts.length >= 2) {
    const artistHint = filenameParts[0];
    const title = filenameParts[filenameParts.length - 1];
    return {
      title,
      artistHint: isUnknownArtist(artistHint) ? null : artistHint,
    };
  }

  const cleanedTitle = cleanFilenameTitle(rawTitle);
  const artistAndTitle = splitArtistAndTitle(cleanedTitle);
  if (artistAndTitle) {
    const artistHint = artistAndTitle.artist;
    return {
      title: cleanFilenameTitle(artistAndTitle.title),
      artistHint: isUnknownArtist(artistHint) ? null : artistHint,
    };
  }

  return { title: cleanedTitle, artistHint: null };
};

export const createTrackSignature = (track: AudioTrack) => {
  const { title, artistHint } = getRecordingSearchInfo(track);
  return JSON.stringify([
    normalizeRecordingTitle(title),
    normalizeText(artistHint ?? ""),
    normalizeText(track.album ?? ""),
    typeof track.duration === "number" && Number.isFinite(track.duration)
      ? Math.round(track.duration)
      : null,
  ]);
};

const getArtistCredit = (value: unknown) => {
  if (!Array.isArray(value)) return null;
  let credit = "";
  for (const item of value) {
    if (typeof item === "string") {
      credit += item;
      continue;
    }
    if (!isRecord(item)) continue;
    const artist = isRecord(item.artist) ? item.artist : null;
    const name =
      typeof item.name === "string"
        ? item.name
        : typeof artist?.name === "string"
          ? artist.name
          : "";
    if (name) credit += name;
    if (typeof item.joinphrase === "string") credit += item.joinphrase;
  }
  const trimmedCredit = credit.trim();
  return isUnknownArtist(trimmedCredit) ? null : trimmedCredit || null;
};

const hasMatchingRelease = (value: unknown, album: string) => {
  if (!Array.isArray(value)) return false;
  return value.some(
    (release) =>
      isRecord(release) &&
      typeof release.title === "string" &&
      normalizeText(release.title) === normalizeText(album),
  );
};

export const findReliableArtist = (
  response: SearchResponse,
  track: AudioTrack,
  title: string,
): string | null => {
  const recordings = Array.isArray(response.recordings)
    ? response.recordings.filter(isRecord)
    : [];
  if (
    typeof response.count !== "number" ||
    !Number.isInteger(response.count) ||
    response.count < 1 ||
    response.count > MAX_RESULTS ||
    recordings.length === 0
  ) {
    return null;
  }

  const normalizedTitle = normalizeRecordingTitle(title);
  const durationMs =
    typeof track.duration === "number" &&
    Number.isFinite(track.duration) &&
    track.duration > 0
      ? Math.round(track.duration * 1000)
      : null;
  const matchingRecordings = (recordings as RecordingResult[]).filter(
    (recording) => {
      if (
        typeof recording.title !== "string" ||
        normalizeRecordingTitle(recording.title) !== normalizedTitle ||
        typeof recording.score !== "number" ||
        recording.score < 95
      ) {
        return false;
      }
      if (
        track.album &&
        !isUnknownArtist(track.album) &&
        !hasMatchingRelease(recording.releases, track.album)
      ) {
        return false;
      }
      if (durationMs !== null) {
        return (
          typeof recording.length === "number" &&
          Math.abs(recording.length - durationMs) <= DURATION_TOLERANCE_MS
        );
      }
      return true;
    },
  );

  const artists = new Map<string, string>();
  for (const recording of matchingRecordings) {
    const artist = getArtistCredit(recording["artist-credit"]);
    if (artist) artists.set(normalizeText(artist), artist);
  }
  return artists.size === 1 ? [...artists.values()][0] : null;
};

export const findBestAlternativeCandidate = (
  candidates: ArtistCandidate[],
  resultCount: number,
  track: AudioTrack,
  title: string,
  artistHint: string | null,
): ArtistCandidate | null => {
  if (
    !Number.isInteger(resultCount) ||
    resultCount < 1 ||
    candidates.length === 0
  ) {
    return null;
  }

  const expectedDurationMs =
    typeof track.duration === "number" &&
    Number.isFinite(track.duration) &&
    track.duration > 0
      ? Math.round(track.duration * 1000)
      : null;
  const normalizedTitle = normalizeRecordingTitle(title);
  const normalizedArtistHint = artistHint ? normalizeText(artistHint) : null;
  const normalizedAlbum =
    track.album && !isUnknownArtist(track.album)
      ? normalizeText(track.album)
      : null;

  const rankedCandidates = candidates
    .map((candidate, index) => {
      const candidateInfo = getRecordingSearchInfo({
        uri: "",
        title: candidate.title,
      });
      return {
        candidate,
        index,
        titleMatch:
          normalizeRecordingTitle(candidateInfo.title) === normalizedTitle,
        artistHintMatch:
          normalizedArtistHint !== null &&
          normalizeText(candidate.artist) === normalizedArtistHint,
        albumMatch:
          normalizedAlbum !== null &&
          candidate.album !== undefined &&
          normalizeText(candidate.album) === normalizedAlbum,
        durationDifferenceMs:
          expectedDurationMs !== null && candidate.durationMs !== undefined
            ? Math.abs(candidate.durationMs - expectedDurationMs)
            : null,
      };
    })
    .filter(({ candidate }) => !isUnknownArtist(candidate.artist))
    .sort(
      (left, right) =>
        Number(right.titleMatch) - Number(left.titleMatch) ||
        Number(right.artistHintMatch) - Number(left.artistHintMatch) ||
        Number(right.albumMatch) - Number(left.albumMatch) ||
        (left.durationDifferenceMs ?? Number.POSITIVE_INFINITY) -
          (right.durationDifferenceMs ?? Number.POSITIVE_INFINITY) ||
        left.index - right.index,
    );

  return rankedCandidates[0]?.candidate ?? null;
};
