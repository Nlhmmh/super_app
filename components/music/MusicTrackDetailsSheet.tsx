import CustomModal from "@/components/CustomModal";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { AudioTrack } from "@/contexts";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { ScrollView } from "react-native";
import { useTheme } from "@/theme/ThemeContext";
import { formatMusicTrackTitle } from "./musicLibraryUtils";
import {
  getTrackPlaybackDetails,
  type TrackPlaybackDetails,
} from "./playbackHistoryStore";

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
  const [history, setHistory] = useState<TrackPlaybackDetails | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    if (!open || !track) return;
    let active = true;
    setHistory(null);
    setHistoryError(false);
    void getTrackPlaybackDetails(track.uri)
      .then((details) => {
        if (active) setHistory(details);
      })
      .catch((error: unknown) => {
        console.error("Could not load track playback details:", error);
        if (active) setHistoryError(true);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt, open, track]);

  if (!track) return null;

  const filename = track.filename ?? getFilename(track.uri);
  const extension = filename.includes(".")
    ? filename.split(".").pop()?.toUpperCase()
    : undefined;
  const fileSize = formatFileSize(track.fileSize ?? track.sizeBytes, i18n.language);
  const addedAt = formatDate(track.creationTime, i18n.language);
  const lastPlayed = formatDate(
    history?.lastPlayedAt ?? undefined,
    i18n.language,
  );
  const rows: [string, string | undefined][] = [
    [t("music.track-detail-title"), formatMusicTrackTitle(track.title)],
    [t("music.track-detail-artist"), track.artist],
    [t("music.track-detail-album"), track.album],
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
    [
      t("music.play-count"),
      history ? String(history.playCount) : undefined,
    ],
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
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => setLoadAttempt((attempt) => attempt + 1)}
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <ThemedText type={TextType.LINK}>{t("music.retry")}</ThemedText>
              </TouchableOpacity>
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
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t("music.copy-detail")}
                    onPress={() => void Clipboard.setStringAsync(value)}
                    style={{
                      width: 44,
                      height: 44,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons
                      name="copy-outline"
                      size={20}
                      color={theme.primary}
                    />
                  </TouchableOpacity>
                )}
              </ThemedView>
            ))}
        </ScrollView>
      }
    />
  );
}
