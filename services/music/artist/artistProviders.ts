import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AudioTrack } from "@/contexts";
import { isUnknownArtist } from "@/utils/musicMetadata";
import { AppState } from "react-native";
import {
  DURATION_TOLERANCE_MS,
  MAX_RESULTS,
  findReliableArtist,
  findBestAlternativeCandidate,
  getHttpsUrl,
  getRecordingSearchInfo,
  isRecord,
  normalizeRecordingTitle,
  type SearchResponse,
  type ArtistCandidate,
} from "./artistMatching";
import {
  resolveArtistFromProviders,
  type LookupOutcome,
} from "./artistProviderResolution";

const MUSICBRAINZ_API = "https://musicbrainz.org/ws/2/recording/";
const ITUNES_API = "https://itunes.apple.com/search";
const LRCLIB_API = "https://lrclib.net/api/search";
const LAST_REQUEST_KEY = "music-artist-lookup-last-request-v1";
const ITUNES_LAST_REQUEST_KEY = "music-artist-lookup-itunes-last-request-v1";
const LRCLIB_LAST_REQUEST_KEY = "music-artist-lookup-lrclib-last-request-v1";
const BACKOFF_KEY = "music-artist-lookup-backoff-v1";
const ITUNES_BACKOFF_KEY = "music-artist-lookup-itunes-backoff-v1";
const LRCLIB_BACKOFF_KEY = "music-artist-lookup-lrclib-backoff-v1";
const MIN_REQUEST_INTERVAL_MS = 1100;
const ITUNES_MIN_REQUEST_INTERVAL_MS = 3000;
const LRCLIB_MIN_REQUEST_INTERVAL_MS = 1100;
const REQUEST_TIMEOUT_MS = 20_000;
const BACKOFF_BASE_MS = 30_000;
const BACKOFF_MAX_MS = 15 * 60 * 1000;

let lastRequestAt = 0;
let lastITunesRequestAt = 0;
let lastLrclibRequestAt = 0;
let serviceCooldownUntil = 0;
let itunesCooldownUntil = 0;
let lrclibCooldownUntil = 0;
let consecutiveServiceFailures = 0;
const isAppInactive = () =>
  AppState.currentState !== null && AppState.currentState !== "active";

let providerState: Promise<void> | undefined;
export const loadArtistProviderState = () => {
  providerState ??= Promise.all([
    AsyncStorage.getItem(LAST_REQUEST_KEY),
    AsyncStorage.getItem(ITUNES_LAST_REQUEST_KEY),
    AsyncStorage.getItem(LRCLIB_LAST_REQUEST_KEY),
    AsyncStorage.getItem(BACKOFF_KEY),
    AsyncStorage.getItem(ITUNES_BACKOFF_KEY),
    AsyncStorage.getItem(LRCLIB_BACKOFF_KEY),
  ])
    .then(
      ([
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
      },
    )
    .catch((error: unknown) => {
      console.error("Failed to load artist provider throttling state:", error);
    });
  return providerState;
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

export const searchITunesArtist = async (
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

export const searchArtist = async (
  track: AudioTrack,
): Promise<LookupOutcome> => {
  const { title, artistHint: parsedArtistHint } = getRecordingSearchInfo(track);
  const artistHint =
    parsedArtistHint ??
    (isUnknownArtist(track.artist) ? null : track.artist?.trim() || null);
  if (!title || title.length < 2 || isUnknownArtist(title)) {
    return { status: "no-match" };
  }

  return resolveArtistFromProviders(
    () => searchMusicBrainzArtist(track, title, artistHint),
    () => searchITunesArtist(track, title, artistHint),
    () => searchLrclibArtist(track, title, artistHint),
  );
};
