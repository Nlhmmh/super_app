import AsyncStorage from "@react-native-async-storage/async-storage";
import { isUnknownArtist } from "@/utils/musicMetadata";
import { getHttpsUrl, isRecord } from "./artistMatching";

const CACHE_KEY = "music-artist-lookup-cache-v2";
const CACHE_VERSION = 2;
const MAX_CACHE_ENTRIES = 2000;
type ArtistCacheEntry = {
  signature: string;
  artist: string;
  artwork?: string;
  artworkCheckedAt?: number;
  artworkLookupVersion?: number;
  checkedAt: number;
};

type CacheData = {
  version: 2;
  entries: Record<string, ArtistCacheEntry>;
};

let cacheEntries: Record<string, ArtistCacheEntry> = {};
let cacheLoadPromise: Promise<void> | null = null;
let cacheSaveQueue: Promise<void> = Promise.resolve();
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

export const loadArtistCache = () => {
  cacheLoadPromise ??= AsyncStorage.getItem(CACHE_KEY)
    .then((raw) => {
      if (!raw) return;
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
    })
    .catch((error: unknown) => {
      console.error("Failed to load music artist cache:", error);
      cacheEntries = {};
    });
  return cacheLoadPromise;
};

export const getCachedArtist = (uri: string) => cacheEntries[uri];
export const deleteCachedArtist = (uri: string) => {
  delete cacheEntries[uri];
};
export const cacheArtist = (uri: string, entry: ArtistCacheEntry) => {
  cacheEntries[uri] = entry;
};

export const saveCache = async () => {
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
