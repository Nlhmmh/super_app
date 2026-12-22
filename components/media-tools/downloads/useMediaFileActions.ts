import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import {
  getMediaFileInfo,
  openMediaFile,
  shareMediaFile,
} from "@/services/media-tools/mediaStorage";
import { router } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

/**
 * Playback and hand-off actions for downloaded media. Video opens the
 * existing offline player; audio plays through the shared AudioPlayerContext
 * (no second player). A missing file is reported, never silently skipped.
 */
export function useMediaFileActions() {
  const { t } = useTranslation();
  const { play } = useAudioPlayer();

  const playItem = useCallback(
    async (item: MediaDownload) => {
      if (!item.fileUri) {
        Alert.alert(t("general.error"), t("mediaTools.fileMissing"));
        return;
      }
      try {
        if (!(await getMediaFileInfo(item.fileUri)).exists) {
          Alert.alert(t("general.error"), t("mediaTools.fileMissing"));
          return;
        }
        if (item.mediaType === "video") {
          router.push({
            pathname: "/media-tools/player",
            params: { id: item.id },
          });
          return;
        }
        // Shared AudioPlayerContext (no second player). Its player UI lives on
        // the Music route, so open it expanded; playback errors surface there.
        const playback = play({
          uri: item.fileUri,
          filename: item.filename,
          title: item.filename,
          kind: "music",
        });
        router.push({ pathname: "/music", params: { player: "expanded" } });
        await playback;
      } catch (playError) {
        console.error("Could not play downloaded media:", playError);
        Alert.alert(t("general.error"), t("mediaTools.audioPlaybackFailed"));
      }
    },
    [play, t],
  );

  const shareItem = useCallback(
    async (item: MediaDownload) => {
      if (!item.fileUri) {
        Alert.alert(t("general.error"), t("mediaTools.fileMissing"));
        return;
      }
      try {
        await shareMediaFile(item.fileUri, item.filename, item.mimeType);
      } catch (shareError) {
        console.error("Could not share downloaded media:", shareError);
        Alert.alert(t("general.error"), t("mediaTools.shareFailed"));
      }
    },
    [t],
  );

  const openExternal = useCallback(
    async (item: MediaDownload) => {
      if (!item.fileUri) {
        Alert.alert(t("general.error"), t("mediaTools.fileMissing"));
        return;
      }
      try {
        await openMediaFile(item.fileUri, item.filename, item.mimeType);
      } catch (openError) {
        console.error(
          "Could not open downloaded media in an external app:",
          openError,
        );
        Alert.alert(t("general.error"), t("mediaTools.openExternalFailed"));
      }
    },
    [t],
  );

  return { playItem, shareItem, openExternal };
}
