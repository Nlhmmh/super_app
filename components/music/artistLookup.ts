import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AudioTrack } from "@/contexts";
import { isUnknownArtist } from "@/utils/musicMetadata";
import { AppState } from "react-native";

const MUSICBRAINZ_API = "https://musicbrainz.org/ws/2/recording/";
const ITUNES_API = "https://itunes.apple.com/search";
const LRCLIB_API = "https://lrclib.net/api/search";
const CACHE_KEY = "music-artist-lookup-cache-v2";
const LAST_REQUEST_KEY = "music-artist-lookup-last-request-v1";
const ITUNES_LAST_REQUEST_KEY = "music-artist-lookup-itunes-last-request-v1";
const LRCLIB_LAST_REQUEST_KEY = "music-artist-lookup-lrclib-last-request-v1";
const BACKOFF_KEY = "music-artist-lookup-backoff-v1";
const ITUNES_BACKOFF_KEY = "music-artist-lookup-itunes-backoff-v1";
const LRCLIB_BACKOFF_KEY = "music-artist-lookup-lrclib-backoff-v1";
const CACHE_VERSION = 2;
const MAX_CACHE_ENTRIES = 2000;
const MAX_RESULTS = 10;
const MIN_REQUEST_INTERVAL_MS = 1100;
const ITUNES_MIN_REQUEST_INTERVAL_MS = 3000;
const LRCLIB_MIN_REQUEST_INTERVAL_MS = 1100;
const REQUEST_TIMEOUT_MS = 20_000;
const SUCCESS_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ARTWORK_RECHECK_TTL_MS = 24 * 60 * 60 * 1000;
const ARTWORK_LOOKUP_VERSION = 2;
const DURATION_TOLERANCE_MS = 5000;
const BACKOFF_BASE_MS = 30_000;
const BACKOFF_MAX_MS = 15 * 60 * 1000;

type ArtistCacheEntry = {
  signature: string;
  artist: string;
  artwork?: string;
  artworkCheckedAt?: number;
  artworkLookupVersion?: number;
  checkedAt: number;
};

type RecordingResult = {
  score?: unknown;
  title?: unknown;
  length?: unknown;
  "artist-credit"?: unknown;
  releases?: unknown;
};

type SearchResponse = {
  count?: unknown;
  recordings?: unknown;
};

type ArtistCandidate = {
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  durationMs?: number;
};

type LookupOutcome =
  | { status: "found"; artist: string; artwork?: string }
  | { status: "no-match" }
  | { status: "unavailable" }
  | { status: "deferred"; retryAt?: number }
  | { status: "retry"; retryAt: number };

type CacheData = {
  version: 2;
  entries: Record<string, ArtistCacheEntry>;
};

export type ArtistLookupResult = {
  artist: string | null;
  artwork?: string;
  retryAfterMs?: number;
};

let cacheEntries: Record<string, ArtistCacheEntry> = {};
let lastRequestAt = 0;
let lastITunesRequestAt = 0;
let lastLrclibRequestAt = 0;
let serviceCooldownUntil = 0;
let itunesCooldownUntil = 0;
let lrclibCooldownUntil = 0;
let consecutiveServiceFailures = 0;
let cacheLoadPromise: Promise<void> | null = null;
let cacheSaveQueue: Promise<void> = Promise.resolve();
let requestQueue: Promise<void> = Promise.resolve();
const inFlightLookups = new Map<string, Promise<ArtistLookupResult>>();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getHttpsUrl = (value: unknown) =>
  typeof value === "string" && value.startsWith("https://") ? value : undefined;

const normalizeText = (value: string) =>
  value.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");

const normalizeRecordingTitle = (value: string) =>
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

const getRecordingSearchInfo = (track: AudioTrack) => {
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

const isAppInactive = () =>
  AppState.currentState !== null && AppState.currentState !== "active";

const createTrackSignature = (track: AudioTrack) => {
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

const parseCacheEntry = (value: unknown): ArtistCacheEntry | null => {
  if (
    !isRecord(value) ||
    typeof value.signature !== "string" ||
    typeof value.checkedAt !== "number" ||
    !Number.isFinite(value.checkedAt) ||
    typeof value.artist !== "string" ||
    isUnknownArtist(value.artist)
  ) {
    return null;
  }
  return {
    signature: value.signature,
    artist: value.artist,
    artwork: getHttpsUrl(value.artwork),
    artworkCheckedAt:
      typeof value.artworkCheckedAt === "number" &&
      Number.isFinite(value.artworkCheckedAt)
        ? value.artworkCheckedAt
        : undefined,
    artworkLookupVersion:
      typeof value.artworkLookupVersion === "number"
        ? value.artworkLookupVersion
        : undefined,
    checkedAt: value.checkedAt,
  };
};

const loadCache = () => {
  if (!cacheLoadPromise) {
    cacheLoadPromise = Promise.all([
      AsyncStorage.getItem(CACHE_KEY),
      AsyncStorage.getItem(LAST_REQUEST_KEY),
      AsyncStorage.getItem(ITUNES_LAST_REQUEST_KEY),
      AsyncStorage.getItem(LRCLIB_LAST_REQUEST_KEY),
      AsyncStorage.getItem(BACKOFF_KEY),
      AsyncStorage.getItem(ITUNES_BACKOFF_KEY),
      AsyncStorage.getItem(LRCLIB_BACKOFF_KEY),
    ])
      .then(
        ([
          raw,
          storedLastRequestAt,
          storedITunesLastRequestAt,
          storedLrclibLastRequestAt,
          storedBackoff,
          storedITunesBackoff,
          storedLrclibBackoff,
        ]) => {
          const loadLastRequestAt = (value: string | null) => {
            const parsed = Number(value);
            return value !== null &&
              Number.isFinite(parsed) &&
              parsed <= Date.now()
              ? parsed
              : 0;
          };
          lastRequestAt = loadLastRequestAt(storedLastRequestAt);
          lastITunesRequestAt = loadLastRequestAt(storedITunesLastRequestAt);
          lastLrclibRequestAt = loadLastRequestAt(storedLrclibLastRequestAt);
          const loadProviderCooldown = (
            stored: string | null,
            provider: ProviderName,
          ) => {
            if (!stored) return 0;
            try {
              const parsed: unknown = JSON.parse(stored);
              return isRecord(parsed) &&
                typeof parsed.until === "number" &&
                Number.isFinite(parsed.until)
                ? parsed.until
                : 0;
            } catch (error) {
              console.error(`Failed to load ${provider} backoff:`, error);
              return 0;
            }
          };
          itunesCooldownUntil = loadProviderCooldown(
            storedITunesBackoff,
            "iTunes",
          );
          lrclibCooldownUntil = loadProviderCooldown(
            storedLrclibBackoff,
            "LRCLIB",
          );
          if (storedBackoff) {
            const parsedBackoff: unknown = JSON.parse(storedBackoff);
            if (
              isRecord(parsedBackoff) &&
              typeof parsedBackoff.until === "number" &&
              Number.isFinite(parsedBackoff.until) &&
              typeof parsedBackoff.failures === "number" &&
              Number.isInteger(parsedBackoff.failures) &&
              parsedBackoff.failures >= 0
            ) {
              serviceCooldownUntil = parsedBackoff.until;
              consecutiveServiceFailures = parsedBackoff.failures;
            }
          }
          if (raw) {
            const parsed: unknown = JSON.parse(raw);
            if (
              !isRecord(parsed) ||
              parsed.version !== CACHE_VERSION ||
              !isRecord(parsed.entries)
            ) {
              throw new Error("Invalid music artist cache");
            }
            cacheEntries = Object.fromEntries(
              Object.entries(parsed.entries)
                .map(([uri, entry]) => [uri, parseCacheEntry(entry)] as const)
                .filter(
                  (entry): entry is readonly [string, ArtistCacheEntry] =>
                    entry[1] !== null,
                ),
            );
          }
        },
      )
      .catch((error: unknown) => {
        console.error("Failed to load music artist cache:", error);
        cacheEntries = {};
      });
  }
  return cacheLoadPromise;
};

type ProviderName = "iTunes" | "LRCLIB";
type RequestSlot =
  | { status: "ready"; requestedAt: number }
  | { status: "deferred" }
  | { status: "unavailable" };

const reserveProviderRequestSlot = async (
  provider: ProviderName,
  storageKey: string,
  lastRequestAt: number,
  minimumIntervalMs: number,
): Promise<RequestSlot> => {
  if (isAppInactive()) return { status: "deferred" };
  const waitMs = Math.max(0, minimumIntervalMs - (Date.now() - lastRequestAt));
  if (waitMs > 0) {
    await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
  }
  if (isAppInactive()) return { status: "deferred" };

  const requestedAt = Date.now();
  try {
    await AsyncStorage.setItem(storageKey, String(requestedAt));
  } catch (error) {
    console.error(`Failed to persist ${provider} request timing:`, error);
    return { status: "unavailable" };
  }
  return { status: "ready", requestedAt };
};

const fetchProviderJson = async (
  provider: ProviderName,
  url: string,
): Promise<{ response: Response; data: unknown } | null> => {
  const headers = {
    Accept: "application/json",
    "User-Agent": "SuperApp/1.0.0 (Android music metadata lookup)",
  };
  console.info(`${provider} API request`, {
    method: "GET",
    url,
    headers,
    body: null,
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    const responseBody = await response.text();
    console.info(`${provider} API response`, {
      status: response.status,
      headers: {
        contentType: response.headers.get("Content-Type"),
        retryAfter: response.headers.get("Retry-After"),
      },
      body:
        provider === "LRCLIB"
          ? "[omitted: LRCLIB responses may contain lyrics]"
          : responseBody.length > 4000
            ? `${responseBody.slice(0, 4000)}… [truncated]`
            : responseBody,
    });

    let data: unknown = null;
    if (response.ok) {
      try {
        data = JSON.parse(responseBody);
      } catch (error) {
        console.error(`${provider} returned invalid JSON:`, error);
      }
    }
    return { response, data };
  } catch (error) {
    console.warn(`${provider} request failed:`, error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

const saveCache = async () => {
  const retainedEntries = Object.fromEntries(
    Object.entries(cacheEntries)
      .sort(([, first], [, second]) => second.checkedAt - first.checkedAt)
      .slice(0, MAX_CACHE_ENTRIES),
  );
  cacheEntries = retainedEntries;
  const data: CacheData = {
    version: CACHE_VERSION,
    entries: retainedEntries,
  };
  const write = cacheSaveQueue
    .catch(() => undefined)
    .then(() => AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data)));
  cacheSaveQueue = write.catch((error: unknown) => {
    console.error("Failed to save music artist cache:", error);
  });
  await cacheSaveQueue;
};

const escapePhrase = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

const persistServiceBackoff = async () => {
  try {
    await AsyncStorage.setItem(
      BACKOFF_KEY,
      JSON.stringify({
        until: serviceCooldownUntil,
        failures: consecutiveServiceFailures,
      }),
    );
  } catch (error) {
    console.error("Failed to persist MusicBrainz retry backoff:", error);
  }
};

const parseRetryAfterMs = (retryAfter: string | null) => {
  const retryAfterSeconds = Number(retryAfter);
  const retryAfterDate = retryAfter ? Date.parse(retryAfter) : Number.NaN;
  return Number.isFinite(retryAfterSeconds)
    ? Math.max(0, retryAfterSeconds * 1000)
    : Number.isFinite(retryAfterDate)
      ? Math.max(0, retryAfterDate - Date.now())
      : 0;
};

const startServiceBackoff = async (retryAfter: string | null) => {
  const retryAfterMs = parseRetryAfterMs(retryAfter);
  const exponentialDelay = Math.min(
    BACKOFF_BASE_MS * 2 ** consecutiveServiceFailures,
    BACKOFF_MAX_MS,
  );
  consecutiveServiceFailures += 1;
  serviceCooldownUntil = Date.now() + Math.max(exponentialDelay, retryAfterMs);
  await persistServiceBackoff();
  return serviceCooldownUntil;
};

const startProviderBackoff = async (
  provider: ProviderName,
  retryAfter: string | null,
  minimumDelayMs: number,
): Promise<number> => {
  const cooldownUntil =
    Date.now() + Math.max(minimumDelayMs, parseRetryAfterMs(retryAfter));
  if (provider === "iTunes") itunesCooldownUntil = cooldownUntil;
  else lrclibCooldownUntil = cooldownUntil;
  const backoffKey =
    provider === "iTunes" ? ITUNES_BACKOFF_KEY : LRCLIB_BACKOFF_KEY;
  try {
    await AsyncStorage.setItem(
      backoffKey,
      JSON.stringify({ until: cooldownUntil }),
    );
  } catch (error) {
    console.error(`Failed to persist ${provider} backoff:`, error);
  }
  return cooldownUntil;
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

const createSearchUrl = (
  track: AudioTrack,
  title: string,
  artistHint: string | null,
) => {
  const terms = [`recording:"${escapePhrase(title)}"`];
  if (artistHint) {
    terms.push(`artist:"${escapePhrase(artistHint)}"`);
  }
  if (track.album && !isUnknownArtist(track.album)) {
    terms.push(`release:"${escapePhrase(track.album.trim())}"`);
  }
  if (
    typeof track.duration === "number" &&
    Number.isFinite(track.duration) &&
    track.duration > 0
  ) {
    const durationMs = Math.round(track.duration * 1000);
    terms.push(
      `dur:[${Math.max(0, durationMs - DURATION_TOLERANCE_MS)} TO ${durationMs + DURATION_TOLERANCE_MS}]`,
    );
  }
  const query = encodeURIComponent(terms.join(" AND "));
  return `${MUSICBRAINZ_API}?query=${query}&fmt=json&limit=${MAX_RESULTS}`;
};

const findReliableArtist = (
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

const findBestAlternativeCandidate = (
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

const createAlternativeSearchTerm = (
  title: string,
  artistHint: string | null,
  album: string | undefined,
) =>
  [artistHint, title, album && !isUnknownArtist(album) ? album : null]
    .filter((term): term is string => Boolean(term))
    .join(" ");

const searchMusicBrainzArtist = async (
  track: AudioTrack,
  titleOverride?: string,
  artistHintOverride?: string | null,
): Promise<LookupOutcome> => {
  if (isAppInactive()) {
    console.info("Skipping MusicBrainz request: app is not active.");
    return { status: "deferred" };
  }
  if (Date.now() < serviceCooldownUntil) {
    console.info("Skipping MusicBrainz request during retry backoff.");
    return { status: "retry", retryAt: serviceCooldownUntil };
  }
  const searchInfo = getRecordingSearchInfo(track);
  const title = titleOverride ?? searchInfo.title;
  const artistHint = artistHintOverride ?? searchInfo.artistHint;
  if (!title || title.length < 2 || isUnknownArtist(title)) {
    return { status: "no-match" };
  }

  const waitMs = Math.max(
    0,
    MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt),
  );
  if (waitMs > 0) {
    await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
  }
  if (isAppInactive()) return { status: "deferred" };
  if (Date.now() < serviceCooldownUntil) {
    return { status: "retry", retryAt: serviceCooldownUntil };
  }

  lastRequestAt = Date.now();
  try {
    await AsyncStorage.setItem(LAST_REQUEST_KEY, String(lastRequestAt));
  } catch (error) {
    console.error("Failed to persist MusicBrainz rate limit:", error);
    return { status: "unavailable" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const url = createSearchUrl(track, title, artistHint);
    const headers = {
      Accept: "application/json",
      "User-Agent": "SuperApp/1.0.0 (Android music metadata lookup)",
    };
    console.info("MusicBrainz API request", {
      method: "GET",
      url,
      headers,
      body: null,
    });
    const response = await fetch(url, {
      headers,
      signal: controller.signal,
    });
    const responseBody = await response.text();
    console.info("MusicBrainz API response", {
      status: response.status,
      headers: {
        contentType: response.headers.get("Content-Type"),
        retryAfter: response.headers.get("Retry-After"),
        rateLimitLimit: response.headers.get("X-RateLimit-Limit"),
        rateLimitRemaining: response.headers.get("X-RateLimit-Remaining"),
        rateLimitReset: response.headers.get("X-RateLimit-Reset"),
      },
      body:
        responseBody.length > 4000
          ? `${responseBody.slice(0, 4000)}… [truncated]`
          : responseBody,
    });
    if (!response.ok) {
      if (response.status === 429 || response.status >= 500) {
        console.warn(
          `MusicBrainz returned ${response.status}; pausing lookups before retrying.`,
        );
        return {
          status: "retry",
          retryAt: await startServiceBackoff(
            response.headers.get("Retry-After"),
          ),
        };
      }
      console.warn(`MusicBrainz artist lookup returned ${response.status}`);
      return { status: "unavailable" };
    }
    if (consecutiveServiceFailures > 0) {
      consecutiveServiceFailures = 0;
      serviceCooldownUntil = 0;
      void AsyncStorage.removeItem(BACKOFF_KEY).catch((error: unknown) => {
        console.error("Failed to clear MusicBrainz retry backoff:", error);
      });
    }
    const result: unknown = JSON.parse(responseBody);
    const artist = isRecord(result)
      ? findReliableArtist(result as SearchResponse, track, title)
      : null;
    return artist ? { status: "found", artist } : { status: "no-match" };
  } catch {
    if (isAppInactive()) return { status: "deferred" };
    console.warn("MusicBrainz artist lookup failed; pausing before retrying.");
    return {
      status: "retry",
      retryAt: await startServiceBackoff(null),
    };
  } finally {
    clearTimeout(timeout);
  }
};

const searchITunesArtist = async (
  track: AudioTrack,
  title: string,
  artistHint: string | null,
): Promise<LookupOutcome> => {
  if (Date.now() < itunesCooldownUntil) {
    console.info("Skipping iTunes request during retry backoff.");
    return { status: "retry", retryAt: itunesCooldownUntil };
  }
  const slot = await reserveProviderRequestSlot(
    "iTunes",
    ITUNES_LAST_REQUEST_KEY,
    lastITunesRequestAt,
    ITUNES_MIN_REQUEST_INTERVAL_MS,
  );
  if (slot.status !== "ready") {
    return slot.status === "deferred"
      ? { status: "deferred" }
      : { status: "unavailable" };
  }
  lastITunesRequestAt = slot.requestedAt;

  const term = createAlternativeSearchTerm(title, artistHint, track.album);
  const url = `${ITUNES_API}?term=${encodeURIComponent(term)}&entity=song&media=music&limit=${MAX_RESULTS}`;
  const result = await fetchProviderJson("iTunes", url);
  if (!result) {
    return isAppInactive() ? { status: "deferred" } : { status: "unavailable" };
  }
  if (!result.response.ok) {
    if (result.response.status === 429 || result.response.status >= 500) {
      return {
        status: "retry",
        retryAt: await startProviderBackoff(
          "iTunes",
          result.response.headers.get("Retry-After"),
          ITUNES_MIN_REQUEST_INTERVAL_MS,
        ),
      };
    }
    return { status: "unavailable" };
  }
  if (
    !isRecord(result.data) ||
    !Array.isArray(result.data.results) ||
    typeof result.data.resultCount !== "number"
  ) {
    return { status: "unavailable" };
  }

  const candidates = result.data.results.flatMap((item): ArtistCandidate[] => {
    if (
      !isRecord(item) ||
      typeof item.trackName !== "string" ||
      typeof item.artistName !== "string"
    ) {
      return [];
    }
    return [
      {
        title: item.trackName,
        artist: item.artistName,
        album:
          typeof item.collectionName === "string"
            ? item.collectionName
            : undefined,
        artwork:
          getHttpsUrl(item.artworkUrl100) ?? getHttpsUrl(item.artworkUrl60),
        durationMs:
          typeof item.trackTimeMillis === "number"
            ? item.trackTimeMillis
            : undefined,
      },
    ];
  });
  const candidate = findBestAlternativeCandidate(
    candidates,
    result.data.resultCount,
    track,
    title,
    artistHint,
  );
  if (!candidate) {
    const expectedDurationMs =
      typeof track.duration === "number" &&
      Number.isFinite(track.duration) &&
      track.duration > 0
        ? Math.round(track.duration * 1000)
        : null;
    const exactTitleCandidates = candidates.flatMap((candidate) => {
      const candidateInfo = getRecordingSearchInfo({
        uri: "",
        title: candidate.title,
      });
      if (
        normalizeRecordingTitle(candidateInfo.title) !==
        normalizeRecordingTitle(title)
      ) {
        return [];
      }
      return [
        {
          artist: candidate.artist,
          durationMs: candidate.durationMs,
          durationDifferenceMs:
            expectedDurationMs !== null && candidate.durationMs !== undefined
              ? Math.abs(candidate.durationMs - expectedDurationMs)
              : null,
        },
      ];
    });
    console.info("iTunes match diagnostics", {
      lookupTitle: title,
      resultCount: result.data.resultCount,
      candidateCount: candidates.length,
      expectedDurationMs,
      artistHint,
      trackAlbum: track.album,
      exactTitleCandidates,
    });
  }
  console.info(
    candidate
      ? "iTunes found a reliable artist match."
      : "iTunes candidates did not meet the match checks.",
  );
  return candidate
    ? {
        status: "found",
        artist: candidate.artist,
        artwork: candidate.artwork,
      }
    : { status: "no-match" };
};

const searchLrclibArtist = async (
  track: AudioTrack,
  title: string,
  artistHint: string | null,
): Promise<LookupOutcome> => {
  if (Date.now() < lrclibCooldownUntil) {
    console.info("Skipping LRCLIB request during retry backoff.");
    return { status: "retry", retryAt: lrclibCooldownUntil };
  }
  const slot = await reserveProviderRequestSlot(
    "LRCLIB",
    LRCLIB_LAST_REQUEST_KEY,
    lastLrclibRequestAt,
    LRCLIB_MIN_REQUEST_INTERVAL_MS,
  );
  if (slot.status !== "ready") {
    return slot.status === "deferred"
      ? { status: "deferred" }
      : { status: "unavailable" };
  }
  lastLrclibRequestAt = slot.requestedAt;

  const term = createAlternativeSearchTerm(title, artistHint, track.album);
  const url = `${LRCLIB_API}?q=${encodeURIComponent(term)}`;
  const result = await fetchProviderJson("LRCLIB", url);
  if (!result) {
    return isAppInactive() ? { status: "deferred" } : { status: "unavailable" };
  }
  if (!result.response.ok) {
    if (result.response.status === 429 || result.response.status >= 500) {
      return {
        status: "retry",
        retryAt: await startProviderBackoff(
          "LRCLIB",
          result.response.headers.get("Retry-After"),
          LRCLIB_MIN_REQUEST_INTERVAL_MS,
        ),
      };
    }
    return { status: "unavailable" };
  }
  if (!Array.isArray(result.data)) return { status: "unavailable" };

  const candidates = result.data.flatMap((item): ArtistCandidate[] => {
    if (
      !isRecord(item) ||
      typeof item.trackName !== "string" ||
      typeof item.artistName !== "string"
    ) {
      return [];
    }
    return [
      {
        title: item.trackName,
        artist: item.artistName,
        album: typeof item.albumName === "string" ? item.albumName : undefined,
        durationMs:
          typeof item.duration === "number" && Number.isFinite(item.duration)
            ? item.duration * 1000
            : undefined,
      },
    ];
  });
  const candidate = findBestAlternativeCandidate(
    candidates,
    result.data.length,
    track,
    title,
    artistHint,
  );
  console.info(
    candidate
      ? "LRCLIB found a reliable artist match."
      : "LRCLIB candidates did not meet the match checks.",
  );
  return candidate
    ? { status: "found", artist: candidate.artist }
    : { status: "no-match" };
};

const searchArtist = async (track: AudioTrack): Promise<LookupOutcome> => {
  const { title, artistHint: parsedArtistHint } = getRecordingSearchInfo(track);
  const artistHint =
    parsedArtistHint ??
    (isUnknownArtist(track.artist) ? null : track.artist?.trim() || null);
  if (!title || title.length < 2 || isUnknownArtist(title)) {
    return { status: "no-match" };
  }

  const musicBrainz = await searchMusicBrainzArtist(track, title, artistHint);
  if (musicBrainz.status === "deferred") {
    return musicBrainz;
  }
  if (musicBrainz.status === "found") {
    console.info("MusicBrainz matched; checking iTunes for artwork.");
    const itunes = await searchITunesArtist(track, title, artistHint);
    if (
      itunes.status === "found" &&
      normalizeText(itunes.artist) === normalizeText(musicBrainz.artist)
    ) {
      return { ...musicBrainz, artwork: itunes.artwork };
    }
    return musicBrainz;
  }

  console.info("MusicBrainz had no reliable match; trying iTunes.");
  const itunes = await searchITunesArtist(track, title, artistHint);
  if (itunes.status === "found" || itunes.status === "deferred") {
    return itunes;
  }

  console.info("iTunes had no reliable match; trying LRCLIB.");
  const lrclib = await searchLrclibArtist(track, title, artistHint);
  if (lrclib.status === "found" || lrclib.status === "deferred") {
    return lrclib;
  }

  const retryOutcome = [musicBrainz, itunes, lrclib]
    .filter(
      (outcome): outcome is Extract<LookupOutcome, { status: "retry" }> =>
        outcome.status === "retry",
    )
    .sort((first, second) => second.retryAt - first.retryAt)[0];
  if (retryOutcome) return retryOutcome;

  if (
    musicBrainz.status === "unavailable" ||
    itunes.status === "unavailable" ||
    lrclib.status === "unavailable"
  ) {
    return { status: "unavailable" };
  }
  return { status: "no-match" };
};

const scheduleSearch = (track: AudioTrack) => {
  const search = requestQueue.then(() => searchArtist(track));
  requestQueue = search.then(
    () => undefined,
    () => undefined,
  );
  return search;
};

const lookupArtist = async (
  track: AudioTrack,
  signature: string,
): Promise<ArtistLookupResult> => {
  await loadCache();
  const cached = cacheEntries[track.uri];
  const cachedArtistMatchesTrack =
    isUnknownArtist(track.artist) ||
    (cached !== undefined &&
      normalizeText(track.artist ?? "") === normalizeText(cached.artist));
  if (
    cached?.signature === signature &&
    Date.now() - cached.checkedAt < SUCCESS_CACHE_TTL_MS &&
    cachedArtistMatchesTrack
  ) {
    if (
      !cached.artwork &&
      (cached.artworkLookupVersion !== ARTWORK_LOOKUP_VERSION ||
        Date.now() - (cached.artworkCheckedAt ?? 0) >= ARTWORK_RECHECK_TTL_MS)
    ) {
      const { title, artistHint: parsedArtistHint } =
        getRecordingSearchInfo(track);
      const artworkResult = await searchITunesArtist(
        track,
        title,
        parsedArtistHint ?? cached.artist,
      );
      if (
        artworkResult.status !== "deferred" &&
        artworkResult.status !== "retry"
      ) {
        cached.artworkCheckedAt = Date.now();
        cached.artworkLookupVersion = ARTWORK_LOOKUP_VERSION;
        if (
          artworkResult.status === "found" &&
          normalizeText(artworkResult.artist) === normalizeText(cached.artist)
        ) {
          cached.artwork = artworkResult.artwork;
        }
        await saveCache();
      }
    }
    console.info("Using cached music metadata result.");
    return { artist: cached.artist, artwork: cached.artwork };
  }
  if (cached?.signature === signature) {
    delete cacheEntries[track.uri];
  }

  const outcome = await scheduleSearch(track);
  if (outcome.status === "deferred") {
    return outcome.retryAt
      ? { artist: null, retryAfterMs: outcome.retryAt - Date.now() }
      : { artist: null };
  }
  if (outcome.status === "retry") {
    return { artist: null, retryAfterMs: outcome.retryAt - Date.now() };
  }
  if (outcome.status !== "found") {
    if (outcome.status === "no-match") {
      console.info(
        "No provider found a reliable artist match; another play will retry.",
      );
    }
    return { artist: null };
  }

  const checkedAt = Date.now();
  cacheEntries[track.uri] = {
    signature,
    artist: outcome.artist,
    artwork: outcome.artwork,
    artworkCheckedAt: Date.now(),
    artworkLookupVersion: ARTWORK_LOOKUP_VERSION,
    checkedAt,
  };
  await saveCache();
  return { artist: outcome.artist, artwork: outcome.artwork };
};

export const lookupMusicArtist = (
  track: AudioTrack,
): Promise<ArtistLookupResult> => {
  if (!track.uri || (!isUnknownArtist(track.artist) && track.artwork)) {
    return Promise.resolve({ artist: null });
  }

  const signature = createTrackSignature(track);
  const cacheKey = `${track.uri}\u0000${signature}`;
  const existingLookup = inFlightLookups.get(cacheKey);
  if (existingLookup) return existingLookup;

  const lookup = lookupArtist(track, signature).finally(() => {
    inFlightLookups.delete(cacheKey);
  });
  inFlightLookups.set(cacheKey, lookup);
  return lookup;
};
