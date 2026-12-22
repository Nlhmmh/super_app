import { getMediaFileInfo } from "@/services/media-tools/mediaStorage";
import {
  createPlaybackSessionWriter,
  parsePlaybackSession,
  parseRememberSessionPreference,
  type PlaybackSession,
  type SessionTrack,
} from "@/services/music/playbackSession";
import { getMediaStoreAssetId, isAssetNotFoundError } from "@/utils/trackDeletion";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as MediaLibrary from "expo-media-library/legacy";
import { Platform } from "react-native";

const SESSION_KEY = "music.playback-session.v1";
const REMEMBER_SESSION_KEY = "music.playback-session.remember";
/** Native lookups per batch; yields to the JS thread between batches. */
const RESOLVE_BATCH_SIZE = 8;

export function createPlaybackSessionStorageWriter() {
  return createPlaybackSessionWriter(
    {
      write: (raw) => AsyncStorage.setItem(SESSION_KEY, raw),
      remove: () => AsyncStorage.removeItem(SESSION_KEY),
    },
    (error) => console.warn("Could not save the music playback session:", error),
  );
}

/** Saved session; corrupted or outdated data is discarded. */
export async function loadPlaybackSession(): Promise<PlaybackSession | null> {
  const raw = await AsyncStorage.getItem(SESSION_KEY);
  const session = parsePlaybackSession(raw);
  if (raw && !session) {
    await AsyncStorage.removeItem(SESSION_KEY).catch(() => undefined);
  }
  return session;
}

export async function loadRememberSessionPreference(): Promise<boolean> {
  return parseRememberSessionPreference(
    await AsyncStorage.getItem(REMEMBER_SESSION_KEY),
  );
}

export async function saveRememberSessionPreference(
  enabled: boolean,
): Promise<void> {
  await AsyncStorage.setItem(REMEMBER_SESSION_KEY, String(enabled));
}

/** Restoring is supported where local files can be checked natively. */
export const isSessionRestoreSupported =
  Platform.OS === "android" || Platform.OS === "ios";

/**
 * Whether local audio can be checked now. Without access, files would look
 * missing, so the session is kept and restoring waits for permission.
 */
export async function hasAudioLibraryAccess(): Promise<boolean> {
  try {
    const permission = await MediaLibrary.getPermissionsAsync(false, ["audio"]);
    return permission.granted;
  } catch {
    return false;
  }
}

/** Same rule as the library scan: the filename without its extension. */
const titleFromFilename = (filename: string) => filename.replace(/\.[^.]+$/, "");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

async function resolveTrack(track: SessionTrack): Promise<SessionTrack | null> {
  const assetId = getMediaStoreAssetId(track);
  if (assetId) {
    try {
      // The asset id is stable across renames; its current URI wins.
      const info: unknown = await MediaLibrary.getAssetInfoAsync(assetId);
      if (!isRecord(info) || info.exists === false) return null;
      const uri = typeof info.uri === "string" && info.uri ? info.uri : track.uri;
      const filename =
        typeof info.filename === "string" && info.filename
          ? info.filename
          : track.filename;
      const renamed = Boolean(
        filename && track.filename && filename !== track.filename,
      );
      return {
        ...track,
        uri,
        filename,
        // A filename-derived title follows the rename; approved/tagged
        // titles are kept.
        title:
          renamed && !track.metadataOverridden && filename
            ? titleFromFilename(filename)
            : track.title,
      };
    } catch (error) {
      if (isAssetNotFoundError(error)) return null;
      // Unknown lookup failure: fall back to checking the file itself.
    }
  }
  try {
    const info = await getMediaFileInfo(track.uri);
    return info.exists ? track : null;
  } catch {
    return null;
  }
}

/**
 * Availability of each session track (same order; null = unavailable),
 * looked up in small batches so large queues do not block the JS thread.
 */
export async function resolveSessionTracks(
  tracks: readonly SessionTrack[],
): Promise<(SessionTrack | null)[]> {
  const resolved: (SessionTrack | null)[] = [];
  for (let start = 0; start < tracks.length; start += RESOLVE_BATCH_SIZE) {
    const batch = tracks.slice(start, start + RESOLVE_BATCH_SIZE);
    resolved.push(...(await Promise.all(batch.map(resolveTrack))));
  }
  return resolved;
}
