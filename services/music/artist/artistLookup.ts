import type { AudioTrack } from "@/contexts";
import { isUnknownArtist } from "@/utils/musicMetadata";
import {
  cacheArtist,
  deleteCachedArtist,
  getCachedArtist,
  loadArtistCache,
  saveCache,
} from "./artistCache";
import {
  createTrackSignature,
  getRecordingSearchInfo,
  normalizeText,
} from "./artistMatching";
import {
  loadArtistProviderState,
  searchArtist,
  searchITunesArtist,
} from "./artistProviders";

const SUCCESS_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ARTWORK_RECHECK_TTL_MS = 24 * 60 * 60 * 1000;
const ARTWORK_LOOKUP_VERSION = 2;
export type ArtistLookupResult = {
  artist: string | null;
  artwork?: string;
  retryAfterMs?: number;
};

let requestQueue: Promise<void> = Promise.resolve();
const inFlightLookups = new Map<string, Promise<ArtistLookupResult>>();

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
  await Promise.all([loadArtistCache(), loadArtistProviderState()]);
  const cached = getCachedArtist(track.uri);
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
    deleteCachedArtist(track.uri);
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
  cacheArtist(track.uri, {
    signature,
    artist: outcome.artist,
    artwork: outcome.artwork,
    artworkCheckedAt: Date.now(),
    artworkLookupVersion: ARTWORK_LOOKUP_VERSION,
    checkedAt,
  });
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
