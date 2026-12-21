// Pure helpers for MediaStore-backed track deletion. No React Native or
// Expo imports so they can be unit-tested in plain Node.

export type MediaStoreTrackRef = {
  id?: string;
  uri: string;
};

const NUMERIC_ID = /^\d+$/;
const MEDIASTORE_URI_ID =
  /^content:\/\/media\/external\/[^/]+\/(?:media\/)?(\d+)$/;
const TRAILING_ID = /\/(\d+)$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const readErrorText = (error: unknown): string => {
  if (error instanceof Error) {
    return `${error.name} ${error.message}`.replaceAll("’", "'");
  }
  if (isRecord(error)) {
    const parts: string[] = [];
    for (const key of ["name", "code", "message"] as const) {
      const value = error[key];
      if (typeof value === "string") parts.push(value);
    }
    return parts.join(" ").replaceAll("’", "'");
  }
  return typeof error === "string" ? error.replaceAll("’", "'") : "";
};

/**
 * Stable MediaStore asset ID for a track: the scanned asset `id` when it is
 * numeric, otherwise the numeric suffix of a MediaStore content URI
 * (audio/file/downloads collections all share the Files `_id` space).
 */
export const getMediaStoreAssetId = (
  track: MediaStoreTrackRef,
): string | null => {
  if (track.id && NUMERIC_ID.test(track.id)) return track.id;
  const match = MEDIASTORE_URI_ID.exec(track.uri);
  return match ? match[1] : null;
};

export const getTrailingMediaId = (uri: string): string | null => {
  const match = TRAILING_ID.exec(uri);
  return match ? match[1] : null;
};

/**
 * A Media Tools row references the same physical file when its stored
 * `fileUri` is identical to the track URI or points at the same MediaStore
 * row through a different collection URI (e.g. Downloads vs Audio).
 */
export const mediaDownloadMatchesTrack = (
  fileUri: string,
  track: MediaStoreTrackRef,
): boolean => {
  if (fileUri === track.uri) return true;
  const assetId = getMediaStoreAssetId(track);
  return assetId !== null && getTrailingMediaId(fileUri) === assetId;
};

/**
 * True when the Android system deletion dialog (`createDeleteRequest`, used
 * internally by expo-media-library) was dismissed with a negative result.
 * expo-media-library surfaces this as a PermissionsException reading
 * "User didn't grant write permission to requested files." Other
 * permission failures (for example a missing read permission) do not
 * contain that phrasing and stay hard failures.
 */
export const isMediaStoreDeleteCancellation = (error: unknown): boolean => {
  const text = readErrorText(error).toLocaleLowerCase();
  return text.includes("grant write permission");
};

export const isAssetNotFoundError = (error: unknown): boolean => {
  const text = readErrorText(error).toLocaleLowerCase();
  return (
    text.includes("couldn't find asset") ||
    text.includes("could not find asset") ||
    text.includes("asset not found") ||
    text.includes("e_asset_not_found")
  );
};
