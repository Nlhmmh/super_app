import { File } from "expo-file-system";
import * as Sharing from "expo-sharing";
import {
  PermissionsAndroid,
  Platform,
} from "react-native";
import {
  deleteAndroidDownload,
  getAndroidDownloadInfo,
  openAndroidDownload,
  publishMediaToDownloads,
  renameAndroidDownload,
  shareAndroidDownload,
  type StoredMediaFile,
} from "@/modules/media-downloader/src";

export type MediaFileInfo = {
  exists: boolean;
  sizeBytes: number;
};

async function requestLegacyDownloadsPermission(): Promise<void> {
  if (Number(Platform.Version) >= 29) return;
  const permission = PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE;
  const result = await PermissionsAndroid.request(permission);
  if (result !== PermissionsAndroid.RESULTS.GRANTED) {
    throw new Error("Storage permission is required to save into Downloads.");
  }
}

export async function storeMediaInDownloads(
  sourceUri: string,
  filename: string,
  mimeType: string,
): Promise<StoredMediaFile> {
  if (Platform.OS !== "android") {
    throw new Error("Public Downloads storage is available only on Android.");
  }
  await requestLegacyDownloadsPermission();
  return publishMediaToDownloads(sourceUri, filename, mimeType);
}

export async function getMediaFileInfo(uri: string): Promise<MediaFileInfo> {
  if (Platform.OS === "android" && uri.startsWith("content://")) {
    return getAndroidDownloadInfo(uri);
  }
  const file = new File(uri);
  return {
    exists: file.exists,
    sizeBytes: file.exists ? file.size : 0,
  };
}

export async function deleteMediaFile(uri: string): Promise<void> {
  if (Platform.OS === "android" && uri.startsWith("content://")) {
    const deleted = await deleteAndroidDownload(uri);
    if (!deleted) throw new Error("The downloaded file could not be deleted.");
    return;
  }
  const file = new File(uri);
  if (file.exists) file.delete();
}

export async function renameMediaFile(
  uri: string,
  filename: string,
): Promise<StoredMediaFile> {
  if (Platform.OS === "android" && uri.startsWith("content://")) {
    return renameAndroidDownload(uri, filename);
  }
  const source = new File(uri);
  if (!source.exists) throw new Error("The downloaded file is missing.");
  const destination = new File(source.parentDirectory, filename);
  await source.move(destination);
  return {
    fileUri: destination.uri,
    filename: destination.name,
    sizeBytes: destination.size,
  };
}

export async function shareMediaFile(
  uri: string,
  filename: string,
  mimeType: string,
): Promise<void> {
  if (Platform.OS === "android" && uri.startsWith("content://")) {
    await shareAndroidDownload(uri, filename, mimeType);
    return;
  }
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing is unavailable on this device.");
  }
  await Sharing.shareAsync(uri, {
    dialogTitle: filename,
    mimeType,
  });
}

export async function openMediaFile(
  uri: string,
  filename: string,
  mimeType: string,
): Promise<void> {
  if (Platform.OS === "android" && uri.startsWith("content://")) {
    await openAndroidDownload(uri, filename, mimeType);
    return;
  }
  await new File(uri).preview({ title: filename, mimeType });
}
