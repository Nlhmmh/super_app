import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import HeaderActionButton from "@/components/HeaderActionButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import PressedButton from "@/components/PressedButton";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import {
  analyzeYoutubeVideo,
  getDownloaderEngineInfo,
  type DownloaderEngineInfo,
  type YoutubeVideoInfo,
} from "@/modules/media-downloader/src";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import {
  getMediaFileInfo,
  openMediaFile,
  shareMediaFile,
} from "@/services/media-tools/mediaStorage";
import { inspectDirectMediaUrl } from "@/services/media-tools/providers/DirectDownloadProvider";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { useTheme } from "@/theme/ThemeContext";
import { normalizeMediaUrl } from "@/utils/media-tools/urlValidator";
import {
  getRecommendedYoutubeFormat,
  getYoutubeFormats,
} from "@/utils/media-tools/youtubeFormats";
import * as Clipboard from "expo-clipboard";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import { useVideoPlayer, VideoView } from "expo-video";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  Platform,
  ScrollView,
  Switch,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import type { DirectMediaMetadata } from "@/services/media-tools/providers/DirectDownloadProvider";

export type MediaToolsPage =
  | "home"
  | "downloader"
  | "downloads"
  | "library"
  | "player"
  | "settings";

const formatBytes = (bytes: number | null | undefined): string => {
  if (
    bytes === null ||
    bytes === undefined ||
    !Number.isFinite(bytes) ||
    bytes < 0
  )
    return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
};

const formatTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

function reportMediaAction(
  action: Promise<unknown>,
  translate: (key: string) => string,
): void {
  void action.catch((error: unknown) => {
    console.error("Media Tools action failed:", error);
    Alert.alert(
      translate("general.error"),
      error instanceof Error
        ? error.message
        : translate("mediaTools.actionFailed"),
    );
  });
}

function ActionButton({
  label,
  icon,
  onPress,
  tone = "primary",
  disabled = false,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  tone?: "primary" | "secondary" | "danger";
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  const colors =
    tone === "primary"
      ? {
          backgroundColor: theme.primaryContainer,
          color: theme.onPrimaryContainer,
        }
      : tone === "danger"
        ? {
            backgroundColor: theme.errorContainer,
            color: theme.onErrorContainer,
          }
        : {
            backgroundColor: theme.surfaceVariant,
            color: theme.onSurfaceVariant,
          };
  return (
    <PressedButton
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 46,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
        paddingHorizontal: 14,
        borderRadius: 14,
        backgroundColor: colors.backgroundColor,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <Ionicons name={icon} size={18} color={colors.color} />
      <ThemedText type={TextType.SM} bold style={{ color: colors.color }}>
        {label}
      </ThemedText>
    </PressedButton>
  );
}

function SurfaceCard({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        gap: 10,
        padding: 16,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        backgroundColor: theme.surface,
      }}
    >
      {children}
    </ThemedView>
  );
}

function MediaToolsHome({ onOpenHelp }: { onOpenHelp: () => void }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const links: {
    key: string;
    route: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    {
      key: "downloader",
      route: "/media-tools/downloader",
      icon: "download",
    },
    {
      key: "downloads",
      route: "/media-tools/downloads",
      icon: "cloud-download",
    },
    {
      key: "library",
      route: "/media-tools/library",
      icon: "albums",
    },
    {
      key: "player",
      route: "/media-tools/player",
      icon: "play-circle",
    },
    {
      key: "settings",
      route: "/media-tools/settings",
      icon: "settings",
    },
  ];
  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("home.media-tools")}
        rightElement={
          <HeaderActionButton
            icon="help-circle-outline"
            accessibilityLabel={t("mediaTools.help")}
            onPress={onOpenHelp}
          />
        }
      />
      <FlatList
        data={links}
        keyExtractor={(item) => item.key}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        ListHeaderComponent={
          <ThemedText style={{ marginBottom: 12, color: theme.textTint }}>
            {t(
              Platform.OS === "android"
                ? "mediaTools.description"
                : "mediaTools.descriptionIos",
            )}
          </ThemedText>
        }
        renderItem={({ item }) => (
          <ActionButton
            label={t(`mediaTools.${item.key}`)}
            icon={item.icon}
            tone="secondary"
            onPress={() => router.push(item.route as never)}
          />
        )}
      />
    </ThemedView>
  );
}

function Downloader() {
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
        getRecommendedYoutubeFormat(
          youtubeInfo?.formats ?? [],
          mediaTab,
        )?.formatId ?? youtubeFormats[0].formatId,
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
                <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                  {youtubeInfo.durationSeconds !== null
                    ? formatTime(youtubeInfo.durationSeconds)
                    : ""}
                  {youtubeInfo.uploadDate
                    ? `${youtubeInfo.durationSeconds !== null ? " · " : ""}${youtubeInfo.uploadDate}`
                    : ""}
                </ThemedText>
                {youtubeInfo.description ? (
                  <ThemedText numberOfLines={4} style={{ color: theme.textTint }}>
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
                              selected
                                ? "radio-button-on"
                                : "radio-button-off"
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
                      placeholder={
                        metadata.filename || t("mediaTools.filename")
                      }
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

function DownloadCard({
  item,
  actions,
  speed,
}: {
  item: MediaDownload;
  actions: React.ReactNode;
  speed?: number;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const progress =
    item.expectedBytes && item.expectedBytes > 0
      ? Math.min(1, item.downloadedBytes / item.expectedBytes)
      : 0;
  const secondsRemaining =
    speed && item.expectedBytes
      ? Math.ceil(
          Math.max(0, item.expectedBytes - item.downloadedBytes) / speed,
        )
      : null;
  return (
    <SurfaceCard>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Ionicons
          name={item.mediaType === "audio" ? "musical-notes" : "videocam"}
          size={26}
          color={theme.primary}
        />
        <ThemedView style={{ flex: 1 }}>
          <ThemedText bold numberOfLines={2}>
            {item.filename}
          </ThemedText>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t(`mediaTools.status.${item.status}`)}
          </ThemedText>
        </ThemedView>
      </View>
      {(item.status === "downloading" ||
        item.status === "preparing" ||
        item.status === "processing") && (
        <ThemedView style={{ gap: 5 }}>
          {item.expectedBytes !== null && item.expectedBytes > 0 ? (
            <ThemedView
              style={{
                height: 7,
                overflow: "hidden",
                borderRadius: 4,
                backgroundColor: theme.surfaceVariant,
              }}
            >
              <ThemedView
                style={{
                  width: `${Math.round(progress * 100)}%`,
                  height: "100%",
                  backgroundColor: theme.primary,
                }}
              />
            </ThemedView>
          ) : (
            <ActivityIndicator color={theme.primary} size="small" />
          )}
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {formatBytes(item.downloadedBytes)} /{" "}
            {formatBytes(item.expectedBytes)}
            {speed && speed > 0 ? ` · ${formatBytes(speed)}/s` : ""}
            {secondsRemaining !== null
              ? ` · ${formatTime(secondsRemaining)} ${t("mediaTools.remaining")}`
              : ""}
          </ThemedText>
        </ThemedView>
      )}
      {item.error && (
        <ThemedText type={TextType.SM} style={{ color: theme.error }}>
          {item.error}
        </ThemedText>
      )}
      {item.status === "completed" && (
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {formatBytes(item.downloadedBytes)}
        </ThemedText>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {actions}
      </View>
    </SurfaceCard>
  );
}

function DownloadManager() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const active = manager.downloads.filter((item) =>
    ["queued", "preparing", "downloading", "paused", "processing"].includes(
      item.status,
    ),
  );
  const history = manager.downloads.filter((item) =>
    ["completed", "failed", "cancelled"].includes(item.status),
  );

  const clearHistory = () =>
    Alert.alert(
      t("mediaTools.clearHistory"),
      t("mediaTools.clearHistoryConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("mediaTools.clearHistory"),
          style: "destructive",
          onPress: () => reportMediaAction(manager.clearHistory(), t),
        },
      ],
    );

  const renderItem = ({ item }: { item: MediaDownload }) => (
    <DownloadCard
      item={item}
      speed={manager.speeds[item.id]}
      actions={
        <>
          {item.status === "downloading" && item.provider === "direct" && (
            <ActionButton
              label={t("mediaTools.pause")}
              icon="pause"
              tone="secondary"
              onPress={() => reportMediaAction(manager.pause(item.id), t)}
            />
          )}
          {item.status === "paused" && (
            <ActionButton
              label={t("mediaTools.resume")}
              icon="play"
              onPress={() => reportMediaAction(manager.resume(item.id), t)}
            />
          )}
          {item.status === "queued" && (
            <ActionButton
              label={t("mediaTools.cancel")}
              icon="close"
              tone="danger"
              onPress={() => reportMediaAction(manager.cancel(item.id), t)}
            />
          )}
          {item.status === "downloading" && item.provider === "direct" && (
            <ActionButton
              label={t("mediaTools.cancel")}
              icon="close"
              tone="danger"
              onPress={() => reportMediaAction(manager.cancel(item.id), t)}
            />
          )}
          {["failed", "cancelled"].includes(item.status) && (
            <ActionButton
              label={t("mediaTools.retry")}
              icon="refresh"
              onPress={() => reportMediaAction(manager.retry(item.id), t)}
            />
          )}
          {item.status === "completed" && (
            <ActionButton
              label={t("mediaTools.open")}
              icon="play"
              onPress={() =>
                router.push({
                  pathname: "/media-tools/player",
                  params: { id: item.id },
                })
              }
            />
          )}
          {item.status === "completed" && (
            <ActionButton
              label={t("mediaTools.removeFromHistory")}
              icon="trash-outline"
              tone="danger"
              onPress={() => reportMediaAction(manager.delete(item.id), t)}
            />
          )}
        </>
      }
    />
  );

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("mediaTools.downloads")} />
      <FlatList
        data={[...active, ...history]}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 10 }}>
            <ThemedText type={TextType.L} bold>
              {t("mediaTools.activeDownloads")}
            </ThemedText>
            <ThemedText style={{ color: theme.textTint }}>
              {t("mediaTools.foregroundQueueNotice")}
            </ThemedText>
            {!!history.length && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <ThemedText type={TextType.L} bold>
                  {t("mediaTools.history")}
                </ThemedText>
                <ActionButton
                  label={t("mediaTools.clearHistory")}
                  icon="trash-outline"
                  tone="danger"
                  onPress={clearHistory}
                />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          <ThemedView
            style={{ alignItems: "center", gap: 10, paddingVertical: 42 }}
          >
            <Ionicons
              name="cloud-download-outline"
              size={44}
              color={theme.textTint}
            />
            <ThemedText type={TextType.L} bold>
              {t("mediaTools.emptyDownloads")}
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

function MediaLibrary() {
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
              onPress={() => setFilter(item)}
            />
          ))}
          <ActionButton
            label={
              layout === "list" ? t("mediaTools.grid") : t("mediaTools.list")
            }
            icon={layout === "list" ? "grid" : "list"}
            tone="secondary"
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

function OfflinePlayer() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const manager = useDownloadManager();
  const { currentTrack, isPlaying, pause } = useAudioPlayer();
  const item = manager.downloads.find((download) => download.id === id);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const savedPositionRef = useRef(item?.lastPosition ?? 0);
  const source = item?.fileUri ?? null;
  const player = useVideoPlayer(source, (instance) => {
    instance.timeUpdateEventInterval = 1;
    instance.staysActiveInBackground = false;
  });

  useEffect(() => {
    if (currentTrack && isPlaying) void pause();
  }, [currentTrack, isPlaying, pause]);

  useEffect(() => {
    savedPositionRef.current = item?.lastPosition ?? 0;
  }, [item?.id, item?.lastPosition]);

  const downloadId = item?.id;
  const mediaType = item?.mediaType;
  const saveLastPosition = manager.setLastPosition;
  useEffect(() => {
    if (!source || !downloadId) return;
    if (mediaType !== "video") {
      setPlayerError(t("mediaTools.videoOnly"));
      return;
    }
    let active = true;
    let subscription: { remove: () => void } | null = null;
    let timeSubscription: { remove: () => void } | null = null;
    void getMediaFileInfo(source)
      .then((info) => {
        if (!active) return;
        if (!info.exists) {
          setPlayerError(t("mediaTools.fileMissing"));
          return;
        }
        subscription = player.addListener("statusChange", (event) => {
          if (event.status === "readyToPlay") {
            setDuration(player.duration);
            if (
              savedPositionRef.current > 0 &&
              savedPositionRef.current < player.duration
            ) {
              player.currentTime = savedPositionRef.current;
            }
          } else if (event.status === "error") {
            setPlayerError(event.error?.message || t("mediaTools.playerError"));
          }
        });
        timeSubscription = player.addListener("timeUpdate", (event) => {
          setPosition(event.currentTime);
          if (Number.isFinite(player.duration)) setDuration(player.duration);
          if (Math.floor(event.currentTime) % 5 === 0) {
            void saveLastPosition(downloadId, event.currentTime).catch(
              (error: unknown) => {
                console.error(
                  "Could not persist video playback position:",
                  error,
                );
              },
            );
          }
        });
        player.play();
      })
      .catch((error: unknown) => {
        console.error("Could not access downloaded video:", error);
        if (active) setPlayerError(t("mediaTools.playerError"));
      });
    return () => {
      active = false;
      subscription?.remove();
      timeSubscription?.remove();
      void saveLastPosition(downloadId, player.currentTime).catch(
        (error: unknown) => {
          console.error("Could not save final video playback position:", error);
        },
      );
    };
  }, [source, downloadId, mediaType, saveLastPosition, player, t]);

  const togglePlayback = () => {
    if (player.playing) player.pause();
    else player.play();
  };

  if (!item || !source) {
    return (
      <ThemedView style={{ flex: 1 }} useTheme>
        <BackBtnWithTitle title={t("mediaTools.player")} />
        <ThemedView
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 24,
            gap: 12,
          }}
        >
          <ThemedText>{t("mediaTools.chooseVideo")}</ThemedText>
          <ActionButton
            label={t("mediaTools.library")}
            icon="albums"
            onPress={() => router.replace("/media-tools/library")}
          />
        </ThemedView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("mediaTools.player")} />
      <View style={{ padding: 16, gap: 14 }}>
        <ThemedText type={TextType.L} bold numberOfLines={2}>
          {item.filename}
        </ThemedText>
        <VideoView
          player={player}
          style={{
            width: "100%",
            aspectRatio: 16 / 9,
            backgroundColor: "#000",
            borderRadius: 16,
          }}
          nativeControls
          contentFit="contain"
          allowsPictureInPicture
          fullscreenOptions={{ enable: true }}
        />
        {playerError && (
          <ThemedText type={TextType.ERROR}>{playerError}</ThemedText>
        )}
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <ThemedText type={TextType.SM}>{formatTime(position)}</ThemedText>
          <ThemedText
            type={TextType.SM}
          >{`-${formatTime(Math.max(0, duration - position))}`}</ThemedText>
        </View>
        <Slider
          accessibilityLabel={t("mediaTools.seek")}
          minimumValue={0}
          maximumValue={duration || 1}
          value={Math.min(position, duration || position)}
          disabled={!duration}
          onSlidingComplete={(value) => {
            player.currentTime = value;
          }}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outline}
          thumbTintColor={theme.primary}
        />
        <View
          style={{ flexDirection: "row", justifyContent: "center", gap: 12 }}
        >
          <ActionButton
            label="-10s"
            icon="play-back"
            tone="secondary"
            onPress={() => {
              player.currentTime = Math.max(0, position - 10);
            }}
          />
          <ActionButton
            label={
              player.playing ? t("mediaTools.pause") : t("mediaTools.play")
            }
            icon={player.playing ? "pause" : "play"}
            onPress={togglePlayback}
          />
          <ActionButton
            label="+10s"
            icon="play-forward"
            tone="secondary"
            onPress={() => {
              player.currentTime = Math.min(duration, position + 10);
            }}
          />
        </View>
        <ThemedText type={TextType.SM}>
          {t("mediaTools.speed")}: {playbackRate}×
        </ThemedText>
        <Slider
          accessibilityLabel={t("mediaTools.speed")}
          minimumValue={0.5}
          maximumValue={2}
          step={0.25}
          value={playbackRate}
          onValueChange={(value) => {
            setPlaybackRate(value);
            player.playbackRate = value;
          }}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outline}
          thumbTintColor={theme.primary}
        />
        <ThemedText type={TextType.SM}>{t("mediaTools.volume")}</ThemedText>
        <Slider
          accessibilityLabel={t("mediaTools.volume")}
          minimumValue={0}
          maximumValue={1}
          value={player.volume}
          onValueChange={(value) => {
            player.volume = value;
          }}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outline}
          thumbTintColor={theme.primary}
        />
      </View>
    </ThemedView>
  );
}

function MediaSettings() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const [engineInfo, setEngineInfo] = useState<DownloaderEngineInfo | null>(
    null,
  );
  const [engineChecking, setEngineChecking] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const bytesUsed = manager.downloads
    .filter((item) => item.status === "completed")
    .reduce((sum, item) => sum + item.downloadedBytes, 0);
  const confirmClear = () =>
    Alert.alert(
      t("mediaTools.clearHistory"),
      t("mediaTools.clearHistoryConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("mediaTools.clearHistory"),
          style: "destructive",
          onPress: () => reportMediaAction(manager.clearHistory(), t),
        },
      ],
    );
  const checkEngine = async () => {
    setEngineChecking(true);
    setEngineError(null);
    try {
      setEngineInfo(await getDownloaderEngineInfo());
    } catch (error) {
      console.error("Could not check the YouTube downloader engine:", error);
      setEngineError(
        error instanceof Error ? error.message : t("mediaTools.engineCheckFailed"),
      );
    } finally {
      setEngineChecking(false);
    }
  };
  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("mediaTools.settings")} />
      <FlatList
        data={[]}
        renderItem={() => null}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        ListHeaderComponent={
          <ThemedView style={{ gap: 12 }}>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.downloadPreferences")}
              </ThemedText>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <ThemedView style={{ flex: 1 }}>
                  <ThemedText bold>{t("mediaTools.wifiOnly")}</ThemedText>
                  <ThemedText
                    type={TextType.SM}
                    style={{ color: theme.textTint }}
                  >
                    {t("mediaTools.wifiOnlyDescription")}
                  </ThemedText>
                </ThemedView>
                <Switch
                  value={manager.wifiOnly}
                  onValueChange={(value) =>
                    reportMediaAction(manager.setWifiOnly(value), t)
                  }
                />
              </View>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("mediaTools.storageLocation")}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("mediaTools.qualitySetting")}
              </ThemedText>
            </SurfaceCard>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.storageUsage")}
              </ThemedText>
              <ThemedText>{formatBytes(bytesUsed)}</ThemedText>
            </SurfaceCard>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.engineStatus")}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {Platform.OS === "android"
                  ? engineInfo
                    ? `${t("mediaTools.ytDlpVersion")}: ${engineInfo.ytDlpVersion} · ${t("mediaTools.ejsVersion")}: ${engineInfo.ytDlpEjsVersion} · Python ${engineInfo.pythonVersion}`
                    : t("mediaTools.engineNotChecked")
                  : t("mediaTools.engineAndroidOnly")}
              </ThemedText>
              {engineInfo ? (
                <ThemedText
                  type={TextType.SM}
                  style={{
                    color:
                      engineInfo.quickJsAvailable && engineInfo.ffmpegAvailable
                        ? theme.primary
                        : theme.error,
                  }}
                >
                  {engineInfo.quickJsAvailable && engineInfo.ffmpegAvailable
                    ? t("mediaTools.engineCompatible")
                    : t("mediaTools.engineIncompatible")}
                </ThemedText>
              ) : null}
              {engineError ? (
                <ThemedText type={TextType.ERROR}>{engineError}</ThemedText>
              ) : null}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <ActionButton
                  label={t("mediaTools.checkEngine")}
                  icon="checkmark-circle-outline"
                  tone="secondary"
                  disabled={
                    Platform.OS !== "android" || engineChecking
                  }
                  onPress={() => void checkEngine()}
                />
                {engineChecking ? (
                  <ActivityIndicator color={theme.primary} />
                ) : null}
              </View>
            </SurfaceCard>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.historySettings")}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("mediaTools.clearHistoryHelp")}
              </ThemedText>
              <ActionButton
                label={t("mediaTools.clearHistory")}
                icon="trash-outline"
                tone="danger"
                onPress={confirmClear}
              />
            </SurfaceCard>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.currentLimitations")}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("mediaTools.settingsLimitations")}
              </ThemedText>
            </SurfaceCard>
          </ThemedView>
        }
      />
    </ThemedView>
  );
}

function MediaHelpPopup({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { height, width } = useWindowDimensions();
  const sections = [
    { key: "directLinks", icon: "link-outline" },
    { key: "youtubeHelp", icon: "logo-youtube" },
    { key: "formatHelp", icon: "videocam-outline" },
    { key: "storageHelp", icon: "folder-outline" },
    { key: "privacyHelp", icon: "shield-checkmark-outline" },
  ] as const;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          paddingVertical: 24,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("mediaTools.helpClose")}
          onPress={onClose}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: "rgba(0,0,0,0.56)",
          }}
        />
        <ThemedView
          accessibilityViewIsModal
          style={{
            width: Math.min(width - 32, 560),
            maxHeight: height * 0.9,
            overflow: "hidden",
            borderRadius: 24,
            backgroundColor: theme.surface,
            borderWidth: 1,
            borderColor: theme.outlineVariant,
            elevation: 12,
            shadowColor: theme.shadow,
            shadowOpacity: 0.28,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
          }}
        >
          <ThemedView
            style={{
              minHeight: 64,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingLeft: 18,
              paddingRight: 12,
              borderBottomWidth: 1,
              borderBottomColor: theme.outlineVariant,
            }}
          >
            <ThemedText
              type={TextType.XL}
              bold
              numberOfLines={2}
              style={{ flex: 1 }}
            >
              {t("mediaTools.help")}
            </ThemedText>
            <PressedButton
              accessibilityRole="button"
              accessibilityLabel={t("mediaTools.helpClose")}
              onPress={onClose}
              style={{
                width: 42,
                height: 42,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 21,
                backgroundColor: theme.surfaceVariant,
              }}
            >
              <Ionicons
                name="close"
                size={24}
                color={theme.onSurfaceVariant}
              />
            </PressedButton>
          </ThemedView>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
            <ThemedText type={TextType.SM}>
              {t("mediaTools.helpIntro")}
            </ThemedText>
            {sections.map(({ key, icon }) => (
              <ThemedView
                key={key}
                style={{
                  gap: 10,
                  padding: 16,
                  borderRadius: 18,
                  backgroundColor: theme.surfaceVariant,
                }}
              >
                <ThemedView
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    backgroundColor: "transparent",
                  }}
                >
                  <Ionicons
                    name={icon}
                    size={22}
                    color={theme.onSurfaceVariant}
                  />
                  <ThemedText type={TextType.L} bold style={{ flex: 1 }}>
                    {t(`mediaTools.helpSections.${key}.title`)}
                  </ThemedText>
                </ThemedView>
                <ThemedText type={TextType.SM}>
                  {t(`mediaTools.helpSections.${key}.body`)}
                </ThemedText>
              </ThemedView>
            ))}
          </ScrollView>
        </ThemedView>
      </View>
    </Modal>
  );
}

export default function MediaToolsScreen({ page }: { page: MediaToolsPage }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const [helpVisible, setHelpVisible] = useState(false);
  const openHelp = () => setHelpVisible(true);
  const helpButton =
    page === "home" ? (
      <HeaderActionButton
        icon="help-circle-outline"
        accessibilityLabel={t("mediaTools.help")}
        onPress={openHelp}
      />
    ) : undefined;
  const helpPopup =
    page === "home" ? (
      <MediaHelpPopup
        visible={helpVisible}
        onClose={() => setHelpVisible(false)}
      />
    ) : null;
  const screenTitle =
    page === "home" ? t("home.media-tools") : t(`mediaTools.${page}`);
  const featureId =
    page === "home"
      ? "media-tools"
      : `media-tools-${page === "player" ? "player" : page}`;
  useFeatureUsage(featureId);
  if (manager.error) {
    return (
      <>
        <ThemedView style={{ flex: 1 }} useTheme>
          <BackBtnWithTitle title={screenTitle} rightElement={helpButton} />
          <ThemedView style={{ flex: 1, justifyContent: "center", padding: 24 }}>
            <ThemedText type={TextType.ERROR}>
              {t("mediaTools.initializationFailed", { message: manager.error })}
            </ThemedText>
          </ThemedView>
        </ThemedView>
        {helpPopup}
      </>
    );
  }
  if (!manager.isReady) {
    return (
      <>
        <ThemedView style={{ flex: 1 }} useTheme>
          <BackBtnWithTitle title={screenTitle} rightElement={helpButton} />
          <ThemedView
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
            }}
          >
            <ActivityIndicator color={theme.primary} />
            <ThemedText>{t("mediaTools.loading")}</ThemedText>
          </ThemedView>
        </ThemedView>
        {helpPopup}
      </>
    );
  }
  const content = {
    home: <MediaToolsHome onOpenHelp={openHelp} />,
    downloader: <Downloader />,
    downloads: <DownloadManager />,
    library: <MediaLibrary />,
    player: <OfflinePlayer />,
    settings: <MediaSettings />,
  }[page];
  return (
    <>
      {content}
      {helpPopup}
    </>
  );
}
