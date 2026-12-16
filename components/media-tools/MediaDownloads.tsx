import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { useTheme } from "@/theme/ThemeContext";
import {
  formatRemainingDuration,
  getDownloadProgressRatio,
} from "@/utils/media-tools/downloadProgress";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { ActivityIndicator, Alert, FlatList, View } from "react-native";
import {
  formatBytes,
  reportMediaAction,
  ActionButton,
  SurfaceCard,
} from "./mediaShared";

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
  const progress = getDownloadProgressRatio(
    item.downloadedBytes,
    item.expectedBytes,
  );
  const progressPercent = progress === null ? null : Math.round(progress * 100);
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
        item.status === "processing" ||
        item.status === "finalizing" ||
        item.status === "recovering" ||
        item.status === "interrupted" ||
        item.status === "waiting_for_network" ||
        item.status === "paused") && (
        <ThemedView style={{ gap: 5 }}>
          {progress !== null ? (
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
                  width: `${progressPercent}%`,
                  height: "100%",
                  backgroundColor: theme.primary,
                }}
              />
            </ThemedView>
          ) : (
            <ActivityIndicator color={theme.primary} size="small" />
          )}
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {progressPercent !== null ? `${progressPercent}% · ` : ""}
            {formatBytes(item.downloadedBytes)} /{" "}
            {formatBytes(item.expectedBytes)}
            {speed && speed > 0 ? ` · ${formatBytes(speed)}/s` : ""}
            {secondsRemaining !== null
              ? ` · ${t("mediaTools.remainingTime", {
                  time: formatRemainingDuration(secondsRemaining),
                })}`
              : ""}
          </ThemedText>
        </ThemedView>
      )}
      {item.error && (
        <ThemedText type={TextType.SM} style={{ color: theme.error }}>
          {item.error}
        </ThemedText>
      )}
      {item.retryCount > 0 &&
        (item.status === "queued" || item.status === "waiting_for_network") && (
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t("mediaTools.retryAttempt", { count: item.retryCount })}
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

type DownloadFilter = "all" | "active" | "paused" | "completed" | "failed";

const ACTIVE_DOWNLOAD_STATUSES = [
  "queued",
  "preparing",
  "downloading",
  "processing",
  "waiting_for_network",
  "interrupted",
  "recovering",
  "finalizing",
];

export function DownloadManager() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const [filter, setFilter] = useState<DownloadFilter>("all");
  const active = manager.downloads.filter((item) =>
    ACTIVE_DOWNLOAD_STATUSES.includes(item.status),
  );
  const paused = manager.downloads.filter((item) => item.status === "paused");
  const history = manager.downloads.filter((item) =>
    ["completed", "failed", "cancelled"].includes(item.status),
  );
  const visible =
    filter === "all"
      ? [...active, ...paused, ...history]
      : filter === "active"
        ? active
        : filter === "paused"
          ? paused
          : filter === "completed"
            ? manager.downloads.filter((item) => item.status === "completed")
            : manager.downloads.filter((item) => item.status === "failed");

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
          {(item.canPause ||
            (item.provider === "direct" && item.status === "downloading")) && (
            <ActionButton
              label={t("mediaTools.pause")}
              icon="pause"
              tone="secondary"
              onPress={() => reportMediaAction(manager.pause(item.id), t)}
            />
          )}
          {(item.canResume ||
            item.status === "paused" ||
            item.status === "waiting_for_network") && (
            <ActionButton
              label={t("mediaTools.resume")}
              icon="play"
              onPress={() => reportMediaAction(manager.resume(item.id), t)}
            />
          )}
          {(item.canCancel ||
            item.status === "queued" ||
            item.status === "paused" ||
            (item.provider === "direct" && item.status === "downloading")) && (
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
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 10 }}>
            <ThemedText type={TextType.L} bold>
              {t("mediaTools.activeDownloads")}
            </ThemedText>
            <ThemedText style={{ color: theme.textTint }}>
              {t("mediaTools.backgroundQueueNotice")}
            </ThemedText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(
                ["all", "active", "paused", "completed", "failed"] as const
              ).map((value) => (
                <ActionButton
                  key={value}
                  label={t(`mediaTools.filterDownloads.${value}`)}
                  icon={
                    value === "completed"
                      ? "checkmark-circle"
                      : value === "failed"
                        ? "alert-circle"
                        : value === "paused"
                          ? "pause-circle"
                          : value === "active"
                            ? "cloud-download"
                            : "list"
                  }
                  tone="secondary"
                  selected={filter === value}
                  onPress={() => setFilter(value)}
                />
              ))}
            </View>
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
