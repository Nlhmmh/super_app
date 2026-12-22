import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { useTheme } from "@/theme/ThemeContext";
import { getLibraryItems } from "@/utils/media-tools/downloadsView";
import {
  formatPlaybackTime,
  MIN_RESUME_SECONDS,
} from "@/utils/media-tools/videoPlayback";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, StyleSheet, View } from "react-native";
import {
  DownloadsEmptyState,
  formatMediaMeta,
  MediaThumbnail,
} from "../downloads/shared";

const PickerRow = memo(function PickerRow({
  item,
  onPress,
}: {
  item: MediaDownload;
  onPress: (item: MediaDownload) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const resume =
    item.lastPosition >= MIN_RESUME_SECONDS
      ? t("mediaTools.videoPlayer.resumeFrom", {
          time: formatPlaybackTime(item.lastPosition),
        })
      : null;
  const meta = formatMediaMeta(item);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={[item.filename, meta, resume].filter(Boolean).join(", ")}
      onPress={() => onPress(item)}
      animatePress
      showShadow={false}
      pressedBackgroundColor={theme.secondaryContainer}
      style={{
        minHeight: 68,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 8,
        paddingHorizontal: 4,
        borderRadius: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.outlineVariant,
        backgroundColor: "transparent",
      }}
    >
      <MediaThumbnail mediaType="video" size={52} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText
          type={TextType.M}
          numberOfLines={2}
          style={{ color: theme.onBackground, lineHeight: 20 }}
        >
          {item.filename}
        </ThemedText>
        <ThemedText
          type={TextType.XSM}
          numberOfLines={1}
          style={{ color: resume ? theme.primary : theme.textTint }}
        >
          {[meta, resume].filter(Boolean).join(" · ")}
        </ThemedText>
      </View>
      <Ionicons name="play-circle" size={28} color={theme.primary} />
    </TouchableOpacity>
  );
});

/** Shown when the player opens without a video: pick a downloaded video. */
export function VideoPicker() {
  const { t } = useTranslation();
  const manager = useDownloadManager();
  const videos = useMemo(
    () =>
      getLibraryItems(manager.downloads, {
        filter: "video",
        sort: "newest",
        query: "",
      }),
    [manager.downloads],
  );
  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("mediaTools.player")} />
      <FlatList
        data={videos}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <PickerRow
            item={item}
            onPress={(video) =>
              router.push({
                pathname: "/media-tools/player",
                params: { id: video.id },
              })
            }
          />
        )}
        ListHeaderComponent={
          videos.length ? (
            <ThemedText
              type={TextType.SM}
              style={{ paddingHorizontal: 4, paddingBottom: 4 }}
            >
              {t("mediaTools.chooseVideo")}
            </ThemedText>
          ) : undefined
        }
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingBottom: 40,
          flexGrow: 1,
        }}
        ListEmptyComponent={
          <DownloadsEmptyState
            icon="film-outline"
            title={t("mediaTools.videoPlayer.noVideos")}
            description={t("mediaTools.videoPlayer.noVideosHint")}
            actionLabel={t("mediaTools.newDownload")}
            onAction={() => router.push("/media-tools/downloader")}
          />
        }
      />
    </ThemedView>
  );
}
