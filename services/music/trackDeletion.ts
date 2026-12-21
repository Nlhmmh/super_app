import { File } from "expo-file-system";
import * as MediaLibrary from "expo-media-library/legacy";
import { Platform } from "react-native";
import {
  listMediaDownloads,
  type MediaDownload,
} from "@/services/media-tools/mediaDatabase";
import {
  getMediaStoreAssetId,
  isAssetNotFoundError,
  isMediaStoreDeleteCancellation,
  mediaDownloadMatchesTrack,
  type MediaStoreTrackRef,
} from "@/utils/trackDeletion";

export type DeletableTrackFile = MediaStoreTrackRef;
export type TrackFileDeletionOutcome = "deleted" | "cancelled";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Confirms a MediaStore asset is actually gone. expo-media-library returns
 * null (or throws "Couldn't find asset…") once the row no longer exists, so
 * a resolved asset means deletion did not take effect.
 */
export async function isTrackFileDeleted(
  track: DeletableTrackFile,
): Promise<boolean> {
  const assetId = getMediaStoreAssetId(track);
  if (assetId) {
    try {
      const info: unknown = await MediaLibrary.getAssetInfoAsync(assetId);
      if (!info) return true;
      return isRecord(info) && info.exists === false;
    } catch (error) {
      return isAssetNotFoundError(error);
    }
  }
  if (track.uri.startsWith("file://")) {
    return !new File(track.uri).exists;
  }
  return false;
}

/**
 * Permanently deletes the audio file behind a library track from device
 * storage. On Android this delegates to expo-media-library, which uses
 * `MediaStore.createDeleteRequest` (the system confirmation dialog) for
 * files the app does not own, then deletes the MediaStore row. Returns
 * "cancelled" when the user dismisses that system dialog; throws on any
 * other failure so callers keep library records untouched. Success is only
 * reported after the asset is verified missing from MediaStore.
 */
export async function deleteTrackAudioFile(
  track: DeletableTrackFile,
): Promise<TrackFileDeletionOutcome> {
  const assetId = getMediaStoreAssetId(track);

  if (Platform.OS === "android" && assetId) {
    try {
      await MediaLibrary.deleteAssetsAsync([assetId]);
    } catch (error) {
      if (isMediaStoreDeleteCancellation(error)) return "cancelled";
      throw error;
    }
    if (await isTrackFileDeleted(track)) return "deleted";
    throw new Error("The audio file still exists after the deletion request.");
  }

  if (track.uri.startsWith("file://")) {
    if (Platform.OS === "android") {
      // Direct file-path deletion of other apps' media is blocked by scoped
      // storage on modern Android; only MediaStore-managed tracks (handled
      // above) can be deleted here.
      throw new Error(
        "This track is not available in the media library, so it cannot be deleted from the device.",
      );
    }
    const file = new File(track.uri);
    if (!file.exists) return "deleted";
    file.delete();
    if (file.exists) {
      throw new Error("The audio file could not be deleted.");
    }
    return "deleted";
  }

  throw new Error("This track cannot be deleted from the device.");
}

/**
 * Finds the completed Media Tools download that owns the same physical
 * file as this library track, when there is one. Such files are deleted
 * through the download manager instead (which also clears its native job
 * record and in-memory state).
 */
export async function findCompletedMediaDownloadForTrack(
  track: DeletableTrackFile,
): Promise<MediaDownload | null> {
  const downloads = await listMediaDownloads();
  return (
    downloads.find(
      (download) =>
        download.status === "completed" &&
        download.fileUri !== null &&
        mediaDownloadMatchesTrack(download.fileUri, track),
    ) ?? null
  );
}
