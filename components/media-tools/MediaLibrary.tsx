import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import {
  getMediaFileInfo,
  openMediaFile,
  shareMediaFile,
} from "@/services/media-tools/mediaStorage";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, FlatList, Platform, TextInput, View } from "react-native";
import {
  formatBytes,
  reportMediaAction,
  ActionButton,
  SurfaceCard,
} from "./mediaShared";

export function MediaLibrary() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const { play } = useAudioPlayer();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "video" | "audio">("all");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const completed = manager.downloads.filter(
    (item) => item.status === "completed",
  );
  const visible = useMemo(
    () =>
      completed
        .filter((item) => filter === "all" || item.mediaType === filter)
        .filter((item) =>
          item.filename.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .sort((a, b) => b.createdAt - a.createdAt),
    [completed, filter, query],
  );
  const usedBytes = completed.reduce(
    (total, item) => total + item.downloadedBytes,
    0,
  );

  const playItem = async (item: MediaDownload) => {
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
      await play({
        uri: item.fileUri,
        filename: item.filename,
        title: item.filename,
        kind: "music",
      });
    } catch (playError) {
      console.error("Could not play downloaded audio:", playError);
      Alert.alert(t("general.error"), t("mediaTools.audioPlaybackFailed"));
    }
  };

  const shareItem = async (item: MediaDownload) => {
    if (!item.fileUri) return;
    try {
      await shareMediaFile(item.fileUri, item.filename, item.mimeType);
    } catch (shareError) {
      console.error("Could not share downloaded media:", shareError);
      Alert.alert(t("general.error"), t("mediaTools.shareFailed"));
    }
  };

  const openExternal = async (item: MediaDownload) => {
    if (!item.fileUri) return;
    try {
      await openMediaFile(item.fileUri, item.filename, item.mimeType);
    } catch (openError) {
      console.error(
        "Could not open downloaded media in an external app:",
        openError,
      );
      Alert.alert(t("general.error"), t("mediaTools.openExternalFailed"));
    }
  };

  const renameItem = async (item: MediaDownload) => {
    try {
      await manager.rename(item.id, renameText);
      setRenaming(null);
      setRenameText("");
    } catch (renameError) {
      Alert.alert(
        t("general.error"),
        renameError instanceof Error
          ? renameError.message
          : t("mediaTools.renameFailed"),
      );
    }
  };

  const deleteItem = (item: MediaDownload) =>
    Alert.alert(
      t("mediaTools.deleteMedia"),
      t("mediaTools.deleteMediaConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("mediaTools.deleteMedia"),
          style: "destructive",
          onPress: () => reportMediaAction(manager.delete(item.id, true), t),
        },
      ],
    );

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("mediaTools.library")} />
      <View style={{ padding: 14, gap: 10 }}>
        <TextInput
          accessibilityLabel={t("mediaTools.searchLibrary")}
          value={query}
          onChangeText={setQuery}
          placeholder={t("mediaTools.searchLibrary")}
          placeholderTextColor={theme.textTint}
          style={{
            minHeight: 48,
            paddingHorizontal: 14,
            borderWidth: 1,
            borderColor: theme.outlineVariant,
            borderRadius: 14,
            backgroundColor: theme.surface,
            color: theme.text,
          }}
        />
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("mediaTools.storageUsed", { size: formatBytes(usedBytes) })}
        </ThemedText>
        <View style={{ flexDirection: "row", gap: 7, flexWrap: "wrap" }}>
          {(["all", "video", "audio"] as const).map((item) => (
            <ActionButton
              key={item}
              label={t(`mediaTools.filter.${item}`)}
              icon={
                item === "all"
                  ? "apps"
                  : item === "audio"
                    ? "musical-notes"
                    : "videocam"
              }
              tone={filter === item ? "primary" : "secondary"}
              selected={filter === item}
              onPress={() => setFilter(item)}
            />
          ))}
          <ActionButton
            label={
              layout === "list" ? t("mediaTools.grid") : t("mediaTools.list")
            }
            icon={layout === "list" ? "grid" : "list"}
            tone="secondary"
            selected={layout === "grid"}
            onPress={() => setLayout(layout === "list" ? "grid" : "list")}
          />
        </View>
      </View>
      <FlatList
        key={layout}
        data={visible}
        keyExtractor={(item) => item.id}
        numColumns={layout === "grid" ? 2 : 1}
        columnWrapperStyle={layout === "grid" ? { gap: 10 } : undefined}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingBottom: 32,
          gap: 10,
        }}
        renderItem={({ item }) => (
          <View style={{ flex: 1, marginBottom: 10 }}>
            <SurfaceCard>
              <Ionicons
                name={item.mediaType === "audio" ? "musical-notes" : "videocam"}
                size={28}
                color={theme.primary}
              />
              <ThemedText bold numberOfLines={2}>
                {item.filename}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {formatBytes(item.downloadedBytes)}
              </ThemedText>
              {renaming === item.id ? (
                <>
                  <TextInput
                    value={renameText}
                    onChangeText={setRenameText}
                    placeholder={t("mediaTools.filename")}
                    placeholderTextColor={theme.textTint}
                    style={{
                      minHeight: 44,
                      color: theme.text,
                      borderBottomWidth: 1,
                      borderColor: theme.outline,
                    }}
                  />
                  <ActionButton
                    label={t("mediaTools.save")}
                    icon="checkmark"
                    onPress={() => void renameItem(item)}
                  />
                </>
              ) : (
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  <ActionButton
                    label={t("mediaTools.play")}
                    icon="play"
                    onPress={() => void playItem(item)}
                  />
                  <ActionButton
                    label={t("mediaTools.openExternal")}
                    icon="open-outline"
                    tone="secondary"
                    onPress={() => void openExternal(item)}
                  />
                  <ActionButton
                    label={
                      Platform.OS === "ios"
                        ? t("mediaTools.saveToFiles")
                        : t("mediaTools.share")
                    }
                    icon="share-outline"
                    tone="secondary"
                    onPress={() => void shareItem(item)}
                  />
                  <ActionButton
                    label={t("mediaTools.rename")}
                    icon="create-outline"
                    tone="secondary"
                    onPress={() => {
                      setRenaming(item.id);
                      setRenameText(item.filename.replace(/\.[^.]+$/, ""));
                    }}
                  />
                  <ActionButton
                    label={t("mediaTools.deleteMedia")}
                    icon="trash-outline"
                    tone="danger"
                    onPress={() => deleteItem(item)}
                  />
                </View>
              )}
            </SurfaceCard>
          </View>
        )}
        ListEmptyComponent={
          <ThemedView
            style={{ alignItems: "center", gap: 10, paddingVertical: 36 }}
          >
            <Ionicons name="film-outline" size={44} color={theme.textTint} />
            <ThemedText type={TextType.L} bold>
              {t("mediaTools.emptyLibrary")}
            </ThemedText>
            <ActionButton
              label={t("mediaTools.startDownload")}
              icon="download"
              onPress={() => router.push("/media-tools/downloader")}
            />
          </ThemedView>
        }
      />
    </ThemedView>
  );
}
