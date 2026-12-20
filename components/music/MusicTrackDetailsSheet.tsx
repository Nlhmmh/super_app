import CustomModal from "@/components/CustomModal";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { AudioTrack } from "@/contexts";
import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView } from "react-native";
import { useTheme } from "@/theme/ThemeContext";
import { getMusicDisplayTitle } from "./musicLibraryUtils";
import {
  getTrackPlaybackDetails,
  type TrackPlaybackDetails,
} from "@/services/music/playbackHistoryStore";
import { listMetadataOverrides } from "@/services/music/ai-tagging/metadataOverrideStore";
import { getLatestTaggingRecord } from "@/services/music/ai-tagging/musicTaggingStore";
import type {
  MetadataOverride,
  TaggingRecord,
} from "@/services/music/ai-tagging/musicTaggingTypes";
import { useMusicTaggingContextOptional } from "@/contexts/MusicTaggingContext";
import { deterministicSuggestion } from "@/services/music/ai-tagging/filenameNormalizer";
import { loadSmartTaggerSettings } from "@/services/music/ai-tagging/smartTaggerSettingsStore";

type MusicTrackDetailsSheetProps = {
  open: boolean;
  track: AudioTrack | null;
  onClose: () => void;
};

const getFilename = (uri: string) => {
  const filename = uri.split(/[/?#]/).filter(Boolean).pop() ?? "";
  try {
    return decodeURIComponent(filename);
  } catch {
    return filename;
  }
};

const formatFileSize = (value: unknown, locale: string) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(size)} ${units[unitIndex]}`;
};

const formatDate = (value: number | undefined, locale: string) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  const timestamp = value > 1e12 ? value : value * 1000;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
};

export default function MusicTrackDetailsSheet({
  open,
  track,
  onClose,
}: MusicTrackDetailsSheetProps) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const tagging = useMusicTaggingContextOptional();
  const [history, setHistory] = useState<TrackPlaybackDetails | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [override, setOverride] = useState<MetadataOverride | null>(null);
  const [taggingRecord, setTaggingRecord] = useState<TaggingRecord | null>(null);
  const [autoSuggestions, setAutoSuggestions] = useState(false);

  useEffect(() => {
    if (!open || !track) return;
    let active = true;
    setHistory(null);
    setHistoryError(false);
    setOverride(null);
    setTaggingRecord(null);
    void getTrackPlaybackDetails(track.uri)
      .then((details) => {
        if (active) setHistory(details);
      })
      .catch((error: unknown) => {
        console.error("Could not load track playback details:", error);
        if (active) setHistoryError(true);
      });
    void listMetadataOverrides()
      .then((overrides) => {
        if (active) setOverride(overrides.get(track.uri) ?? null);
      })
      .catch((error: unknown) => {
        console.error("Could not load metadata override:", error);
      });
    void getLatestTaggingRecord(track.uri)
      .then((record) => {
        if (active) setTaggingRecord(record);
      })
      .catch((error: unknown) => {
        console.error("Could not load tagging record:", error);
      });
    void loadSmartTaggerSettings()
      .then((loaded) => {
        if (active) setAutoSuggestions(loaded.automaticSuggestions);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [loadAttempt, open, track]);

  if (!track) return null;

  const filename = track.filename ?? getFilename(track.uri);
  const extension = filename.includes(".")
    ? filename.split(".").pop()?.toUpperCase()
    : undefined;
  const fileSize = formatFileSize(
    track.fileSize ?? track.sizeBytes,
    i18n.language,
  );
  const addedAt = formatDate(track.creationTime, i18n.language);
  const lastPlayed = formatDate(
    history?.lastPlayedAt ?? undefined,
    i18n.language,
  );
  const suggestion =
    taggingRecord?.suggestion ??
    (autoSuggestions ? deterministicSuggestion(track) : null);
  const rows: [string, string | undefined][] = [
    [
      t("music.track-detail-title"),
      getMusicDisplayTitle(track.title, track.metadataOverridden === true),
    ],
    [t("music.track-detail-artist"), track.artist],
    [t("music.track-detail-album"), track.album],
    [
      t("music.ai-tagger-original-title"),
      override?.originalTitle ?? undefined,
    ],
    [
      t("music.ai-tagger-original-artist"),
      override?.originalArtist ?? undefined,
    ],
    [t("music.ai-tagger-original-album"), override?.originalAlbum ?? undefined],
    [
      t("music.ai-tagger-source"),
      override
        ? t(`music.ai-tagger-source-${override.metadataSource === "ai-suggestion" ? "ai" : override.metadataSource === "filename" ? "filename" : "manual"}`)
        : undefined,
    ],
    [t("music.ai-tagger-suggested-title"), suggestion?.title ?? undefined],
    [t("music.ai-tagger-suggested-artist"), suggestion?.artist ?? undefined],
    [t("music.ai-tagger-suggested-album"), suggestion?.album ?? undefined],
    [
      t("music.track-detail-duration"),
      typeof track.duration === "number" && track.duration > 0
        ? `${Math.floor(track.duration / 60)}:${String(Math.floor(track.duration % 60)).padStart(2, "0")}`
        : undefined,
    ],
    [t("music.track-detail-format"), extension],
    [t("music.track-detail-filename"), filename],
    [t("music.track-detail-path"), track.uri],
    [t("music.track-detail-size"), fileSize],
    [t("music.track-detail-date-added"), addedAt],
    [t("music.track-detail-last-played"), lastPlayed],
    [t("music.play-count"), history ? String(history.playCount) : undefined],
  ];

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={t("music.track-details")}
      centered
      flexStart
      body={
        <ScrollView
          style={{ maxHeight: 480 }}
          showsVerticalScrollIndicator={false}
        >
          {historyError && (
            <ThemedView style={{ gap: 8, paddingVertical: 8 }}>
              <ThemedText type={TextType.ERROR}>
                {t("music.track-details-load-error")}
              </ThemedText>
              <CustomButton
                title={t("music.retry")}
                variant="secondary"
                size="small"
                textType={TextType.LINK}
                showShadow={false}
                pressedBackgroundColor={theme.primaryContainer}
                onPress={() => setLoadAttempt((attempt) => attempt + 1)}
                style={{
                  minHeight: 44,
                }}
              />
            </ThemedView>
          )}
          {rows
            .filter(
              (row): row is [string, string] =>
                typeof row[1] === "string" && row[1].length > 0,
            )
            .map(([label, value]) => (
              <ThemedView
                key={label}
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: 8,
                  paddingVertical: 8,
                }}
              >
                <ThemedText
                  type={TextType.SM}
                  style={{ width: 106, color: theme.textTint }}
                >
                  {label}
                </ThemedText>
                <ThemedText style={{ flex: 1 }} selectable>
                  {value}
                </ThemedText>
                {value.length > 24 && (
                  <IconButton
                    onIcon="copy-outline"
                    offIcon="copy-outline"
                    size={20}
                    color={theme.primary}
                    accessibilityLabel={t("music.copy-detail")}
                    pressedBackgroundColor={theme.primaryContainer}
                    onPress={() => void Clipboard.setStringAsync(value)}
                    touchTargetSize={44}
                  />
                )}
              </ThemedView>
            ))}
          {tagging && (
            <ThemedView
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
                paddingVertical: 12,
              }}
            >
              <CustomButton
                title={t("music.ai-tagger-fix-action")}
                size="small"
                iconName="sparkles-outline"
                onPress={() => {
                  onClose();
                  tagging.fixTrackWithAi(track);
                }}
                style={{ minHeight: 44 }}
              />
              <CustomButton
                title={t("music.ai-tagger-edit-action")}
                variant="secondary"
                size="small"
                iconName="create-outline"
                onPress={() => {
                  onClose();
                  tagging.editTrackMetadata(track);
                }}
                style={{ minHeight: 44 }}
              />
              <CustomButton
                title={t("music.ai-tagger-regenerate")}
                variant="tertiary"
                size="small"
                iconName="refresh-outline"
                onPress={() => {
                  onClose();
                  tagging.fixTrackWithAi(track);
                }}
                style={{ minHeight: 44 }}
              />
              {override && (
                <CustomButton
                  title={t("music.ai-tagger-restore-action")}
                  variant="secondary"
                  size="small"
                  iconName="arrow-undo-outline"
                  onPress={() => {
                    tagging.restoreTrackMetadata(track);
                    onClose();
                  }}
                  style={{ minHeight: 44 }}
                />
              )}
            </ThemedView>
          )}
        </ScrollView>
      }
    />
  );
}
