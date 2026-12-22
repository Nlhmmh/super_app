import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import MusicActionSheet, {
  type MusicActionSheetItem,
} from "@/components/music/MusicActionSheet";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { useTheme } from "@/theme/ThemeContext";
import { motion } from "@/theme/motion";
import {
  formatRemainingDuration,
  getDownloadProgressRatio,
} from "@/utils/media-tools/downloadProgress";
import {
  getQueueControls,
  getQueuePositions,
  getRemainingSeconds,
  type QueueControls,
  type QueueSection,
} from "@/utils/media-tools/downloadsView";
import { useIsFocused } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SectionList, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { DashboardDownloadProgress } from "../DownloadManagerSummaryCard";
import { formatBytes, reportMediaAction } from "../mediaShared";
import { isIndeterminateStage, statusColor, STATUS_ICONS } from "./downloadStatus";
import {
  DetailRows,
  formatDateTime,
  DownloadsEmptyState,
  formatMediaMeta,
  IndeterminateProgress,
  MediaDialog,
  MediaThumbnail,
  SectionLabel,
  sourceHost,
  useDownloadsMotion,
} from "./shared";
import { Ionicons } from "@expo/vector-icons";

/** Status icon + text; the text crossfades only when the status changes. */
export function DownloadStatusLine({
  item,
  suffix,
}: {
  item: MediaDownload;
  suffix?: string | null;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { enabled } = useDownloadsMotion();
  const color = statusColor(item.status, theme);
  return (
    <Animated.View
      key={item.status}
      entering={enabled ? FadeIn.duration(motion.duration.fast) : undefined}
      style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
    >
      <Ionicons name={STATUS_ICONS[item.status]} size={14} color={color} />
      <ThemedText
        type={TextType.XSM}
        numberOfLines={1}
        style={{ color, flexShrink: 1 }}
      >
        {t(`mediaTools.status.${item.status}`)}
        {suffix ? ` · ${suffix}` : ""}
      </ThemedText>
    </Animated.View>
  );
}

type QueueItemProps = {
  item: MediaDownload;
  speed: number | undefined;
  position: number | undefined;
  nativeManaged: boolean;
  onPause: (item: MediaDownload) => void;
  onResume: (item: MediaDownload) => void;
  onMore: (item: MediaDownload) => void;
};

/**
 * One job. Memoized per item so a progress event for one download only
 * re-renders that card; the bar animates on the UI thread between events.
 */
const QueueItem = memo(function QueueItem({
  item,
  speed,
  position,
  nativeManaged,
  onPause,
  onResume,
  onMore,
}: QueueItemProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { enabled } = useDownloadsMotion();
  const controls: QueueControls = getQueueControls(item, nativeManaged);
  const ratio = getDownloadProgressRatio(
    item.downloadedBytes,
    item.expectedBytes,
  );
  const percent = ratio === null ? null : Math.round(ratio * 100);
  const isQueued = item.status === "queued";
  const showDeterminate =
    ratio !== null &&
    (item.status === "downloading" ||
      item.status === "paused" ||
      item.status === "waiting_for_network" ||
      item.status === "interrupted");
  const showIndeterminate =
    isIndeterminateStage(item.status) ||
    (item.status === "downloading" && ratio === null);
  const validSpeed =
    item.status === "downloading" &&
    typeof speed === "number" &&
    Number.isFinite(speed) &&
    speed > 0
      ? speed
      : undefined;
  const remaining =
    item.status === "downloading" ? getRemainingSeconds(item, validSpeed) : null;
  const meta = formatMediaMeta({ ...item, downloadedBytes: 0 });
  const bytesLine =
    item.downloadedBytes > 0 || (item.expectedBytes ?? 0) > 0
      ? typeof item.expectedBytes === "number" && item.expectedBytes > 0
        ? `${formatBytes(item.downloadedBytes)} / ${formatBytes(item.expectedBytes)}`
        : formatBytes(item.downloadedBytes)
      : null;
  const primary: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    onPress: () => void;
  } | null = controls.pause
    ? {
        icon: "pause",
        label: t("mediaTools.downloadsUi.pauseItem", { name: item.filename }),
        onPress: () => onPause(item),
      }
    : controls.resume
      ? {
          icon: "play",
          label: t("mediaTools.downloadsUi.resumeItem", { name: item.filename }),
          onPress: () => onResume(item),
        }
      : null;
  const statusSuffix =
    isQueued && position !== undefined
      ? t("mediaTools.downloadsUi.queuePosition", { position })
      : item.retryCount > 0 &&
          (item.status === "queued" || item.status === "waiting_for_network")
        ? t("mediaTools.retryAttempt", { count: item.retryCount })
        : null;

  return (
    <Animated.View
      exiting={enabled ? FadeOut.duration(motion.duration.fast) : undefined}
      style={{
        borderRadius: 16,
        padding: isQueued ? 10 : 12,
        gap: 8,
        marginBottom: 8,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <MediaThumbnail mediaType={item.mediaType} size={isQueued ? 40 : 48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText
            type={TextType.SM}
            bold
            numberOfLines={isQueued ? 1 : 2}
            style={{ color: theme.onSecondaryContainer, lineHeight: 18 }}
          >
            {item.filename}
          </ThemedText>
          {!isQueued && meta ? (
            <ThemedText
              type={TextType.XSM}
              numberOfLines={1}
              style={{ color: theme.textTint, lineHeight: 16 }}
            >
              {meta}
            </ThemedText>
          ) : null}
          <DownloadStatusLine item={item} suffix={statusSuffix} />
        </View>
        {primary ? (
          <IconButton
            onIcon={primary.icon}
            offIcon={primary.icon}
            size={20}
            touchTargetSize={44}
            variant="secondary"
            accessibilityLabel={primary.label}
            onPress={primary.onPress}
            animatePress
            hapticFeedback="light"
            showShadow={false}
            color={theme.onPrimaryContainer}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: theme.primaryContainer,
            }}
          />
        ) : null}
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
      </View>
      {!isQueued && (showDeterminate || showIndeterminate) ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={t(`mediaTools.status.${item.status}`)}
          accessibilityValue={
            percent !== null && showDeterminate
              ? { min: 0, max: 100, now: percent }
              : undefined
          }
          style={{ gap: 4 }}
        >
          {showDeterminate ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <DashboardDownloadProgress
                  ratio={ratio}
                  color={
                    item.status === "downloading"
                      ? theme.primary
                      : theme.outline
                  }
                  trackColor={theme.surfaceVariant}
                />
              </View>
              <ThemedText
                type={TextType.XSM}
                bold
                style={{
                  color: theme.onSecondaryContainer,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {percent}%
              </ThemedText>
            </View>
          ) : (
            <IndeterminateProgress
              color={theme.primary}
              trackColor={theme.surfaceVariant}
            />
          )}
          {bytesLine || validSpeed || remaining !== null ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                columnGap: 8,
              }}
            >
              <ThemedText
                type={TextType.XSM}
                style={{ color: theme.textTint, fontVariant: ["tabular-nums"] }}
              >
                {[bytesLine, validSpeed ? `${formatBytes(validSpeed)}/s` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </ThemedText>
              {remaining !== null ? (
                <ThemedText
                  type={TextType.XSM}
                  style={{
                    color: theme.textTint,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {t("mediaTools.remainingTime", {
                    time: formatRemainingDuration(remaining),
                  })}
                </ThemedText>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {item.error &&
      (item.status === "waiting_for_network" ||
        item.status === "interrupted" ||
        item.status === "paused") ? (
        <ThemedText
          type={TextType.XSM}
          numberOfLines={2}
          style={{ color: theme.textTint, lineHeight: 16 }}
        >
          {item.error}
        </ThemedText>
      ) : null}
    </Animated.View>
  );
});

export function DownloadDetailsDialog({
  item,
  onClose,
}: {
  item: MediaDownload | null;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const failed = item?.status === "failed";
  return (
    <MediaDialog
      open={item !== null}
      onClose={onClose}
      icon={failed ? "alert-circle-outline" : "information-circle-outline"}
      destructive={failed}
      title={
        failed
          ? t("mediaTools.downloadsUi.errorDetails")
          : t("mediaTools.downloadsUi.downloadDetails")
      }
    >
      {item ? (
        <DetailRows
          rows={[
            { label: t("mediaTools.fileName"), value: item.filename },
            {
              label: t("mediaTools.downloadsUi.statusLabel"),
              value: t(`mediaTools.status.${item.status}`),
            },
            {
              label: t("mediaTools.downloadsUi.mediaType"),
              value:
                item.mediaType === "audio"
                  ? t("mediaTools.audio")
                  : t("mediaTools.video"),
            },
            {
              label: t("mediaTools.downloadsUi.fileSize"),
              value:
                typeof item.expectedBytes === "number" && item.expectedBytes > 0
                  ? formatBytes(item.expectedBytes)
                  : item.downloadedBytes > 0
                    ? formatBytes(item.downloadedBytes)
                    : null,
            },
            {
              label: t("mediaTools.downloadsUi.source"),
              value:
                item.provider === "youtube"
                  ? t("mediaTools.sourceYoutube")
                  : sourceHost(item.sourceUrl),
            },
            {
              label: t("mediaTools.downloadsUi.addedOn"),
              value: formatDateTime(item.createdAt, i18n.language),
            },
            {
              label: t("mediaTools.downloadsUi.finishedOn"),
              value:
                item.status === "completed" ||
                item.status === "failed" ||
                item.status === "cancelled"
                  ? formatDateTime(
                      item.completedAt ?? item.updatedAt,
                      i18n.language,
                    )
                  : null,
            },
            {
              label: t("mediaTools.downloadsUi.retries"),
              value: item.retryCount > 0 ? String(item.retryCount) : null,
            },
            { label: t("mediaTools.downloadsUi.errorMessage"), value: item.error },
            {
              label: t("mediaTools.downloadsUi.errorCode"),
              value: item.errorCode,
            },
          ]}
        />
      ) : null}
    </MediaDialog>
  );
}

export function QueueTab({
  sections,
  downloads,
  speeds,
  query,
  onNewDownload,
}: {
  sections: QueueSection[];
  downloads: MediaDownload[];
  speeds: Record<string, number>;
  query: string;
  onNewDownload: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const isFocused = useIsFocused();
  const [sheetItem, setSheetItem] = useState<MediaDownload | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [cancelItem, setCancelItem] = useState<MediaDownload | null>(null);
  const [detailsItem, setDetailsItem] = useState<MediaDownload | null>(null);
  const positions = useMemo(() => getQueuePositions(downloads), [downloads]);

  useEffect(() => {
    if (!isFocused) setSheetOpen(false);
  }, [isFocused]);

  const { pause, resume, cancel } = manager;
  const onPause = useCallback(
    (item: MediaDownload) => reportMediaAction(pause(item.id), t),
    [pause, t],
  );
  const onResume = useCallback(
    (item: MediaDownload) => reportMediaAction(resume(item.id), t),
    [resume, t],
  );
  const onMore = useCallback((item: MediaDownload) => {
    setSheetItem(item);
    setSheetOpen(true);
  }, []);

  // Re-read the live record so sheet actions reflect current capability flags.
  const liveSheetItem = sheetItem
    ? (downloads.find((item) => item.id === sheetItem.id) ?? sheetItem)
    : null;
  const sheetGroups = useMemo<MusicActionSheetItem[][]>(() => {
    if (!liveSheetItem) return [];
    const controls = getQueueControls(liveSheetItem, manager.nativeManaged);
    const run = (action: (item: MediaDownload) => void) => () => {
      setSheetOpen(false);
      action(liveSheetItem);
    };
    const primary: MusicActionSheetItem[] = [];
    if (controls.pause) {
      primary.push({
        key: "pause",
        icon: "pause-outline",
        label: t("mediaTools.pause"),
        onPress: run(onPause),
      });
    }
    if (controls.resume) {
      primary.push({
        key: "resume",
        icon: "play-outline",
        label: t("mediaTools.resume"),
        onPress: run(onResume),
      });
    }
    primary.push({
      key: "details",
      icon: "information-circle-outline",
      label: t("mediaTools.downloadsUi.downloadDetails"),
      onPress: run(setDetailsItem),
    });
    return controls.cancel
      ? [
          primary,
          [
            {
              key: "cancel",
              icon: "close-circle-outline",
              label: t("mediaTools.downloadsUi.cancelDownload"),
              destructive: true,
              onPress: run(setCancelItem),
            },
          ],
        ]
      : [primary];
  }, [liveSheetItem, manager.nativeManaged, onPause, onResume, t]);

  return (
    <View style={{ flex: 1 }}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        initialNumToRender={10}
        renderSectionHeader={({ section }) => (
          <SectionLabel
            label={t(`mediaTools.downloadsUi.queueSection.${section.key}`, {
              count: section.data.length,
            })}
          />
        )}
        renderItem={({ item }) => (
          <QueueItem
            item={item}
            speed={speeds[item.id]}
            position={positions.get(item.id)}
            nativeManaged={manager.nativeManaged}
            onPause={onPause}
            onResume={onResume}
            onMore={onMore}
          />
        )}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: 40,
          flexGrow: 1,
        }}
        ListEmptyComponent={
          query.trim() ? (
            <DownloadsEmptyState
              icon="search-outline"
              title={t("mediaTools.downloadsUi.noResults")}
              description={t("mediaTools.downloadsUi.noResultsQuery", {
                query: query.trim(),
              })}
            />
          ) : (
            <DownloadsEmptyState
              icon="cloud-download-outline"
              title={t("mediaTools.noActiveDownloads")}
              description={t("mediaTools.downloadsUi.emptyQueueHint")}
              actionLabel={t("mediaTools.newDownload")}
              onAction={onNewDownload}
            />
          )
        }
      />
      <MusicActionSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        groups={sheetGroups}
        header={
          liveSheetItem ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <MediaThumbnail mediaType={liveSheetItem.mediaType} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText
                  type={TextType.M}
                  bold
                  numberOfLines={2}
                  style={{ color: theme.onBackground, lineHeight: 20 }}
                >
                  {liveSheetItem.filename}
                </ThemedText>
                <DownloadStatusLine item={liveSheetItem} />
              </View>
            </View>
          ) : null
        }
      />
      <MediaDialog
        open={cancelItem !== null}
        onClose={() => setCancelItem(null)}
        icon="close-circle-outline"
        destructive
        title={t("mediaTools.downloadsUi.cancelDownloadTitle")}
        description={
          cancelItem
            ? t("mediaTools.downloadsUi.cancelDownloadConfirm", {
                name: cancelItem.filename,
              })
            : undefined
        }
        cancelLabel={t("mediaTools.downloadsUi.keepDownloading")}
        confirmLabel={t("mediaTools.downloadsUi.cancelDownload")}
        onConfirm={() => {
          if (cancelItem) reportMediaAction(cancel(cancelItem.id), t);
          setCancelItem(null);
        }}
      />
      <DownloadDetailsDialog
        item={
          detailsItem
            ? (downloads.find((item) => item.id === detailsItem.id) ??
              detailsItem)
            : null
        }
        onClose={() => setDetailsItem(null)}
      />
    </View>
  );
}
