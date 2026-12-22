import IconButton from "@/components/IconButton";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import MusicActionSheet, {
  type MusicActionSheetItem,
} from "@/components/music/MusicActionSheet";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { useTheme } from "@/theme/ThemeContext";
import { motion } from "@/theme/motion";
import {
  getHistoryGroup,
  getHistoryTimestamp,
  getKnownFileSize,
  type HistoryFilter,
  type HistorySection,
} from "@/utils/media-tools/downloadsView";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SectionList, StyleSheet, View } from "react-native";
import Animated, { FadeOut, ZoomIn } from "react-native-reanimated";
import { formatBytes, reportMediaAction } from "../mediaShared";
import { statusColor, STATUS_ICONS } from "./downloadStatus";
import { DownloadDetailsDialog, DownloadStatusLine } from "./QueueTab";
import {
  DownloadsEmptyState,
  FilterChips,
  MediaThumbnail,
  SectionLabel,
  useDownloadsMotion,
} from "./shared";
import { useMediaFileActions } from "./useMediaFileActions";

const RECENT_COMPLETION_MS = 10_000;

function formatHistoryTime(
  timestamp: number,
  language: string,
  now: number,
): string {
  const sameDayOrYesterday = getHistoryGroup(timestamp, now) !== "earlier";
  try {
    return sameDayOrYesterday
      ? new Date(timestamp).toLocaleTimeString(language, {
          hour: "numeric",
          minute: "2-digit",
        })
      : new Date(timestamp).toLocaleDateString(language, {
          dateStyle: "medium",
        });
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

const HistoryRow = memo(function HistoryRow({
  item,
  now,
  onPress,
  onMore,
}: {
  item: MediaDownload;
  now: number;
  onPress: (item: MediaDownload) => void;
  onMore: (item: MediaDownload) => void;
}) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const { enabled } = useDownloadsMotion();
  // Brief checkmark pop only for a download that just finished.
  const [justCompleted] = useState(
    () =>
      item.status === "completed" &&
      item.completedAt !== null &&
      now - item.completedAt < RECENT_COMPLETION_MS,
  );
  const size = item.status === "completed" ? getKnownFileSize(item) : null;
  const time = formatHistoryTime(
    getHistoryTimestamp(item),
    i18n.language,
    now,
  );
  const suffix = [size !== null ? formatBytes(size) : null, time]
    .filter(Boolean)
    .join(" · ");
  const color = statusColor(item.status, theme);
  return (
    <Animated.View
      exiting={enabled ? FadeOut.duration(motion.duration.fast) : undefined}
      style={{
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.outlineVariant,
      }}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${item.filename}, ${t(`mediaTools.status.${item.status}`)}, ${suffix}`}
        onPress={() => onPress(item)}
        animatePress
        showShadow={false}
        pressedBackgroundColor={theme.secondaryContainer}
        style={{
          minHeight: 64,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 8,
          paddingHorizontal: 4,
          borderRadius: 12,
          backgroundColor: "transparent",
        }}
      >
        <MediaThumbnail mediaType={item.mediaType} size={44}>
          <Animated.View
            entering={
              enabled && justCompleted
                ? ZoomIn.springify().damping(14)
                : undefined
            }
            style={{
              position: "absolute",
              right: -2,
              bottom: -2,
              borderRadius: 10,
              backgroundColor: theme.background,
            }}
          >
            <Ionicons name={STATUS_ICONS[item.status]} size={18} color={color} />
          </Animated.View>
        </MediaThumbnail>
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText
            type={TextType.SM}
            bold
            numberOfLines={2}
            style={{ color: theme.onBackground, lineHeight: 18 }}
          >
            {item.filename}
          </ThemedText>
          <DownloadStatusLine item={item} suffix={suffix} />
          {item.status === "failed" && item.error ? (
            <ThemedText
              type={TextType.XSM}
              numberOfLines={1}
              style={{ color: theme.textTint, lineHeight: 16 }}
            >
              {item.error}
            </ThemedText>
          ) : null}
        </View>
        <IconButton
          onIcon="ellipsis-vertical"
          offIcon="ellipsis-vertical"
          size={18}
          touchTargetSize={44}
          accessibilityLabel={t("mediaTools.downloadsUi.moreActions", {
            name: item.filename,
          })}
          onPress={() => onMore(item)}
          animatePress
          hapticFeedback="selection"
          showShadow={false}
          color={theme.onSurfaceVariant}
        />
      </TouchableOpacity>
    </Animated.View>
  );
});

export function HistoryTab({
  sections,
  filter,
  onChangeFilter,
  query,
  now,
  hasAnyHistory,
  onShowInLibrary,
}: {
  sections: HistorySection[];
  filter: HistoryFilter;
  onChangeFilter: (filter: HistoryFilter) => void;
  query: string;
  now: number;
  hasAnyHistory: boolean;
  onShowInLibrary: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const isFocused = useIsFocused();
  const { playItem } = useMediaFileActions();
  const [sheetItem, setSheetItem] = useState<MediaDownload | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [detailsItem, setDetailsItem] = useState<MediaDownload | null>(null);

  useEffect(() => {
    if (!isFocused) setSheetOpen(false);
  }, [isFocused]);

  const filterOptions = useMemo(
    () =>
      (["all", "completed", "failed", "cancelled"] as const).map((value) => ({
        value,
        label:
          value === "all"
            ? t("mediaTools.filter.all")
            : t(`mediaTools.status.${value}`),
      })),
    [t],
  );

  const { retry, removeFromHistory } = manager;
  const onPress = useCallback(
    (item: MediaDownload) => {
      if (item.status === "completed" && item.fileUri) {
        void playItem(item);
        return;
      }
      setDetailsItem(item);
    },
    [playItem],
  );
  const onMore = useCallback((item: MediaDownload) => {
    setSheetItem(item);
    setSheetOpen(true);
  }, []);

  const sheetGroups = useMemo<MusicActionSheetItem[][]>(() => {
    if (!sheetItem) return [];
    const run = (action: (item: MediaDownload) => void) => () => {
      setSheetOpen(false);
      action(sheetItem);
    };
    const primary: MusicActionSheetItem[] = [];
    if (sheetItem.status === "completed" && sheetItem.fileUri) {
      primary.push(
        {
          key: "play",
          icon: "play-outline",
          label: t("mediaTools.play"),
          onPress: run((item) => void playItem(item)),
        },
        {
          key: "library",
          icon: "folder-open-outline",
          label: t("mediaTools.downloadsUi.showInLibrary"),
          onPress: run(onShowInLibrary),
        },
      );
    }
    if (sheetItem.status === "failed" || sheetItem.status === "cancelled") {
      primary.push({
        key: "retry",
        icon: "refresh-outline",
        label: t("mediaTools.retry"),
        onPress: run((item) => reportMediaAction(retry(item.id), t)),
      });
    }
    primary.push({
      key: "details",
      icon: "information-circle-outline",
      label:
        sheetItem.status === "failed"
          ? t("mediaTools.downloadsUi.errorDetails")
          : t("mediaTools.downloadsUi.downloadDetails"),
      onPress: run(setDetailsItem),
    });
    return [
      primary,
      [
        {
          key: "remove",
          icon: "remove-circle-outline",
          label: t("mediaTools.downloadsUi.removeFromHistory"),
          onPress: run((item) =>
            reportMediaAction(removeFromHistory(item.id), t),
          ),
        },
      ],
    ];
  }, [onShowInLibrary, playItem, removeFromHistory, retry, sheetItem, t]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
        <FilterChips<HistoryFilter>
          options={filterOptions}
          value={filter}
          onChange={onChangeFilter}
          accessibilityLabel={t("mediaTools.downloadsUi.statusFilter")}
        />
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        initialNumToRender={12}
        renderSectionHeader={({ section }) => (
          <SectionLabel
            label={t(`mediaTools.downloadsUi.historyGroup.${section.key}`)}
          />
        )}
        renderItem={({ item }) => (
          <HistoryRow item={item} now={now} onPress={onPress} onMore={onMore} />
        )}
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingBottom: 40,
          flexGrow: 1,
        }}
        ListEmptyComponent={
          hasAnyHistory ? (
            <DownloadsEmptyState
              icon="search-outline"
              title={t("mediaTools.downloadsUi.noResults")}
              description={
                query.trim()
                  ? t("mediaTools.downloadsUi.noResultsQuery", {
                      query: query.trim(),
                    })
                  : t("mediaTools.downloadsUi.noResultsFilter")
              }
            />
          ) : (
            <DownloadsEmptyState
              icon="time-outline"
              title={t("mediaTools.downloadsUi.emptyHistory")}
              description={t("mediaTools.downloadsUi.emptyHistoryHint")}
            />
          )
        }
      />
      <MusicActionSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        groups={sheetGroups}
        header={
          sheetItem ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <MediaThumbnail mediaType={sheetItem.mediaType} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText
                  type={TextType.M}
                  bold
                  numberOfLines={2}
                  style={{ color: theme.onBackground, lineHeight: 20 }}
                >
                  {sheetItem.filename}
                </ThemedText>
                <DownloadStatusLine item={sheetItem} />
              </View>
            </View>
          ) : null
        }
      />
      <DownloadDetailsDialog
        item={detailsItem}
        onClose={() => setDetailsItem(null)}
      />
    </View>
  );
}
