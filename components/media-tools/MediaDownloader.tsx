import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import {
  analyzeYoutubeVideo,
  type YoutubeVideoInfo,
} from "@/modules/media-downloader/src";
import { inspectDirectMediaUrl } from "@/services/media-tools/providers/DirectDownloadProvider";
import { useTheme } from "@/theme/ThemeContext";
import { normalizeMediaUrl } from "@/utils/media-tools/urlValidator";
import {
  getRecommendedYoutubeFormat,
  getYoutubeFormats,
} from "@/utils/media-tools/youtubeFormats";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  Platform,
  TextInput,
  View,
} from "react-native";
import type { DirectMediaMetadata } from "@/services/media-tools/providers/DirectDownloadProvider";
import {
  formatBytes,
  formatTime,
  ActionButton,
  SurfaceCard,
} from "./mediaShared";

export function Downloader() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { enqueue, enqueueYoutube } = useDownloadManager();
  const params = useLocalSearchParams<{ url?: string | string[] }>();
  const [url, setUrl] = useState("");
  const [filename, setFilename] = useState("");
  const [metadata, setMetadata] = useState<DirectMediaMetadata | null>(null);
  const [youtubeInfo, setYoutubeInfo] = useState<YoutubeVideoInfo | null>(null);
  const [selectedYoutubeFormat, setSelectedYoutubeFormat] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mediaTab, setMediaTab] = useState<"video" | "audio">("video");
  const isAndroid = Platform.OS === "android";
  const isYoutubeUnavailable =
    !isAndroid && normalizeMediaUrl(url).kind === "youtube";
  const youtubeFormats = useMemo(() => {
    return getYoutubeFormats(youtubeInfo?.formats ?? [], mediaTab);
  }, [mediaTab, youtubeInfo]);

  useEffect(() => {
    const sharedUrl = Array.isArray(params.url) ? params.url[0] : params.url;
    if (sharedUrl) setUrl(sharedUrl);
  }, [params.url]);

  useEffect(() => {
    if (
      youtubeFormats.length &&
      !youtubeFormats.some(
        (format) => format.formatId === selectedYoutubeFormat,
      )
    ) {
      setSelectedYoutubeFormat(
        getRecommendedYoutubeFormat(youtubeInfo?.formats ?? [], mediaTab)
          ?.formatId ?? youtubeFormats[0].formatId,
      );
    }
  }, [mediaTab, selectedYoutubeFormat, youtubeFormats, youtubeInfo]);

  const inspect = async () => {
    setError(null);
    setMetadata(null);
    setYoutubeInfo(null);
    setSelectedYoutubeFormat("");
    const validation = normalizeMediaUrl(url);
    if (validation.kind === "youtube") {
      if (!isAndroid) {
        setError(t("mediaTools.youtubeAndroidOnly"));
        return;
      }
      setChecking(true);
      try {
        setUrl(validation.url);
        const info = await analyzeYoutubeVideo(validation.url);
        setYoutubeInfo(info);
      } catch (inspectionError) {
        setError(
          inspectionError instanceof Error
            ? inspectionError.message
            : t("mediaTools.inspectFailed"),
        );
      } finally {
        setChecking(false);
      }
      return;
    }
    if (validation.kind !== "direct") {
      setError(t("mediaTools.invalidUrl"));
      return;
    }
    setChecking(true);
    try {
      setUrl(validation.url);
      const result = await inspectDirectMediaUrl(validation.url);
      setMetadata(result);
      setMediaTab(result.mimeType.startsWith("audio/") ? "audio" : "video");
    } catch (inspectionError) {
      setError(
        inspectionError instanceof Error
          ? inspectionError.message
          : t("mediaTools.inspectFailed"),
      );
    } finally {
      setChecking(false);
    }
  };

  const paste = async () => {
    try {
      const value = await Clipboard.getStringAsync();
      if (value) {
        setUrl(value.trim());
        setMetadata(null);
        setYoutubeInfo(null);
        setSelectedYoutubeFormat("");
        setError(null);
      } else {
        Alert.alert(t("mediaTools.title"), t("mediaTools.clipboardEmpty"));
      }
    } catch (clipboardError) {
      console.error(
        "Could not read the clipboard for a media URL:",
        clipboardError,
      );
      Alert.alert(t("general.error"), t("mediaTools.clipboardFailed"));
    }
  };

  const download = async () => {
    if (youtubeInfo) {
      if (!isAndroid) {
        setError(t("mediaTools.youtubeAndroidOnly"));
        return;
      }
      const selectedFormat = youtubeFormats.find(
        (format) => format.formatId === selectedYoutubeFormat,
      );
      if (!selectedFormat) {
        setError(t("mediaTools.noFormats"));
        return;
      }
      try {
        await enqueueYoutube({
          url: youtubeInfo.webpageUrl || url,
          formatId: selectedFormat.formatId,
          title: filename.trim() || youtubeInfo.title || youtubeInfo.id,
          mediaType: mediaTab,
        });
        Alert.alert(t("mediaTools.title"), t("mediaTools.queued"));
        router.push("/media-tools/downloads");
      } catch (downloadError) {
        setError(
          downloadError instanceof Error
            ? downloadError.message
            : t("mediaTools.enqueueFailed"),
        );
      }
      return;
    }
    if (!metadata) return;
    if (
      mediaTab !== (metadata.mimeType.startsWith("audio/") ? "audio" : "video")
    ) {
      setError(t("mediaTools.formatMismatch"));
      return;
    }
    try {
      await enqueue({ url, filename: filename.trim() || undefined });
      Alert.alert(t("mediaTools.title"), t("mediaTools.queued"));
      router.push("/media-tools/downloads");
    } catch (downloadError) {
      setError(
        downloadError instanceof Error
          ? downloadError.message
          : t("mediaTools.enqueueFailed"),
      );
    }
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("mediaTools.downloader")} />
      <FlatList
        data={[]}
        renderItem={() => null}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 36 }}
        ListHeaderComponent={
          <ThemedView style={{ gap: 14 }}>
            <ThemedText style={{ color: theme.textTint }}>
              {t(
                isAndroid
                  ? "mediaTools.downloaderDescription"
                  : "mediaTools.downloaderIosDescription",
              )}
            </ThemedText>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.urlLabel")}
              </ThemedText>
              <TextInput
                accessibilityLabel={t("mediaTools.urlLabel")}
                value={url}
                onChangeText={(value) => {
                  setUrl(value);
                  setMetadata(null);
                  setYoutubeInfo(null);
                  setSelectedYoutubeFormat("");
                  setError(null);
                }}
                placeholder={t("mediaTools.urlPlaceholder")}
                placeholderTextColor={theme.textTint}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                multiline
                style={{
                  minHeight: 54,
                  maxHeight: 120,
                  padding: 12,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: theme.outlineVariant,
                  color: theme.text,
                  backgroundColor: theme.background,
                }}
              />
              {isYoutubeUnavailable ? (
                <ThemedText type={TextType.SM} style={{ color: theme.error }}>
                  {t("mediaTools.youtubeAndroidOnly")}
                </ThemedText>
              ) : null}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <ActionButton
                  label={t("mediaTools.paste")}
                  icon="clipboard-outline"
                  tone="secondary"
                  onPress={() => void paste()}
                />
                <ActionButton
                  label={t("mediaTools.clear")}
                  icon="close-circle-outline"
                  tone="secondary"
                  onPress={() => {
                    setUrl("");
                    setMetadata(null);
                    setYoutubeInfo(null);
                    setSelectedYoutubeFormat("");
                    setError(null);
                  }}
                />
              </View>
              <ActionButton
                label={
                  checking
                    ? t("mediaTools.checking")
                    : t(
                        isAndroid
                          ? "mediaTools.preview"
                          : "mediaTools.directPreview",
                      )
                }
                icon="search"
                onPress={() => void inspect()}
                disabled={!url.trim() || checking || isYoutubeUnavailable}
              />
            </SurfaceCard>

            {checking && (
              <SurfaceCard>
                <ActivityIndicator color={theme.primary} />
                <ThemedText style={{ textAlign: "center" }}>
                  {t("mediaTools.checking")}
                </ThemedText>
              </SurfaceCard>
            )}

            {youtubeInfo && (
              <SurfaceCard>
                <ThemedText type={TextType.L} bold>
                  {t("mediaTools.previewTitle")}
                </ThemedText>
                {youtubeInfo.thumbnailUrl ? (
                  <Image
                    source={{ uri: youtubeInfo.thumbnailUrl }}
                    accessibilityLabel={t("mediaTools.thumbnail")}
                    resizeMode="cover"
                    style={{
                      width: "100%",
                      aspectRatio: 16 / 9,
                      borderRadius: 14,
                      backgroundColor: theme.surfaceVariant,
                    }}
                  />
                ) : null}
                <ThemedText type={TextType.L} bold>
                  {youtubeInfo.title || t("mediaTools.unknownTitle")}
                </ThemedText>
                {youtubeInfo.channel ? (
                  <ThemedText style={{ color: theme.textTint }}>
                    {youtubeInfo.channel}
                  </ThemedText>
                ) : null}
                <ThemedText
                  type={TextType.SM}
                  style={{ color: theme.textTint }}
                >
                  {youtubeInfo.durationSeconds !== null
                    ? formatTime(youtubeInfo.durationSeconds)
                    : ""}
                  {youtubeInfo.uploadDate
                    ? `${youtubeInfo.durationSeconds !== null ? " · " : ""}${youtubeInfo.uploadDate}`
                    : ""}
                </ThemedText>
                {youtubeInfo.description ? (
                  <ThemedText
                    numberOfLines={4}
                    style={{ color: theme.textTint }}
                  >
                    {youtubeInfo.description}
                  </ThemedText>
                ) : null}
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["video", "audio"] as const).map((tab) => (
                    <ActionButton
                      key={tab}
                      label={t(`mediaTools.${tab}`)}
                      icon={tab === "video" ? "videocam" : "musical-notes"}
                      tone={mediaTab === tab ? "primary" : "secondary"}
                      selected={mediaTab === tab}
                      onPress={() => setMediaTab(tab)}
                    />
                  ))}
                </View>
                {youtubeFormats.length ? (
                  <ThemedView style={{ gap: 8 }}>
                    {youtubeFormats.map((format) => {
                      const selected =
                        selectedYoutubeFormat === format.formatId;
                      const label =
                        mediaTab === "video"
                          ? `${format.height ? `${format.height}p` : format.note || t("mediaTools.unknownQuality")} · ${(format.ext || "unknown").toUpperCase()}`
                          : `${format.audioBitrate ? `${Math.round(format.audioBitrate)} kbps · ` : ""}${(format.ext || "unknown").toUpperCase()}`;
                      const details = [
                        format.fps ? `${format.fps} fps` : null,
                        mediaTab === "video"
                          ? format.videoCodec
                          : format.audioCodec,
                        format.sizeBytes !== null
                          ? `${t("mediaTools.estimatedSize")} ${formatBytes(format.sizeBytes)}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      return (
                        <Pressable
                          key={format.formatId}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          accessibilityLabel={`${label}${details ? `, ${details}` : ""}`}
                          onPress={() =>
                            setSelectedYoutubeFormat(format.formatId)
                          }
                          style={{
                            minHeight: 54,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                            padding: 12,
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: selected
                              ? theme.primary
                              : theme.outlineVariant,
                            backgroundColor: selected
                              ? theme.primaryContainer
                              : theme.surface,
                          }}
                        >
                          <Ionicons
                            name={
                              selected ? "radio-button-on" : "radio-button-off"
                            }
                            size={21}
                            color={theme.primary}
                          />
                          <ThemedView style={{ flex: 1 }}>
                            <ThemedText bold>{label}</ThemedText>
                            {details ? (
                              <ThemedText
                                type={TextType.SM}
                                style={{ color: theme.textTint }}
                              >
                                {details}
                              </ThemedText>
                            ) : null}
                          </ThemedView>
                        </Pressable>
                      );
                    })}
                  </ThemedView>
                ) : (
                  <ThemedText style={{ color: theme.textTint }}>
                    {t("mediaTools.noFormats")}
                  </ThemedText>
                )}
                <TextInput
                  accessibilityLabel={t("mediaTools.filename")}
                  value={filename}
                  onChangeText={setFilename}
                  placeholder={youtubeInfo.title || t("mediaTools.filename")}
                  placeholderTextColor={theme.textTint}
                  autoCapitalize="sentences"
                  style={{
                    minHeight: 48,
                    paddingHorizontal: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: theme.outlineVariant,
                    color: theme.text,
                  }}
                />
                <ActionButton
                  label={t("mediaTools.startDownload")}
                  icon="download"
                  onPress={() => void download()}
                  disabled={!youtubeFormats.length}
                />
              </SurfaceCard>
            )}

            {metadata && (
              <SurfaceCard>
                <ThemedText type={TextType.L} bold>
                  {t("mediaTools.previewTitle")}
                </ThemedText>
                <ThemedView
                  style={{
                    minHeight: 92,
                    borderRadius: 14,
                    backgroundColor: theme.surfaceVariant,
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                    gap: 14,
                    padding: 12,
                  }}
                >
                  <Ionicons
                    name={
                      metadata.mimeType.startsWith("audio/")
                        ? "musical-notes"
                        : "videocam"
                    }
                    size={34}
                    color={theme.primary}
                  />
                  <ThemedView style={{ flex: 1 }}>
                    <ThemedText bold numberOfLines={2}>
                      {metadata.filename ||
                        metadata.url.split("/").pop() ||
                        t("mediaTools.unknownTitle")}
                    </ThemedText>
                    <ThemedText
                      type={TextType.SM}
                      style={{ color: theme.textTint }}
                    >
                      {metadata.mimeType}
                      {" · "}
                      {formatBytes(metadata.sizeBytes)}
                    </ThemedText>
                  </ThemedView>
                </ThemedView>
                <>
                  <ThemedText
                    type={TextType.SM}
                    style={{ color: theme.textTint }}
                  >
                    {t("mediaTools.noPreviewMetadata")}
                  </ThemedText>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {(["video", "audio"] as const).map((tab) => (
                      <ActionButton
                        key={tab}
                        label={t(`mediaTools.${tab}`)}
                        icon={tab === "video" ? "videocam" : "musical-notes"}
                        tone={mediaTab === tab ? "primary" : "secondary"}
                        selected={mediaTab === tab}
                        onPress={() => setMediaTab(tab)}
                      />
                    ))}
                  </View>
                  <ThemedText
                    type={TextType.SM}
                    style={{ color: theme.textTint }}
                  >
                    {t("mediaTools.originalQualityOnly")}
                  </ThemedText>
                  <TextInput
                    accessibilityLabel={t("mediaTools.filename")}
                    value={filename}
                    onChangeText={setFilename}
                    placeholder={metadata.filename || t("mediaTools.filename")}
                    placeholderTextColor={theme.textTint}
                    autoCapitalize="sentences"
                    style={{
                      minHeight: 48,
                      paddingHorizontal: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: theme.outlineVariant,
                      color: theme.text,
                    }}
                  />
                  <ActionButton
                    label={t("mediaTools.startDownload")}
                    icon="download"
                    onPress={() => void download()}
                  />
                </>
              </SurfaceCard>
            )}
            {error && (
              <SurfaceCard>
                <ThemedText type={TextType.ERROR}>{error}</ThemedText>
              </SurfaceCard>
            )}
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("mediaTools.providerNotice")}
            </ThemedText>
          </ThemedView>
        }
      />
    </ThemedView>
  );
}
