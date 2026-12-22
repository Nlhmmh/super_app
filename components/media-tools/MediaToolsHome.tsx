import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import IconButton from "@/components/IconButton";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import {
  getDownloadDashboardSummary,
  getDownloadedMediaStats,
} from "@/utils/media-tools/dashboardStats";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import DownloadManagerSummaryCard from "./DownloadManagerSummaryCard";
import MediaDashboardTile from "./MediaDashboardTile";
import MediaDownloaderHeroCard from "./MediaDownloaderHeroCard";
import { formatBytes } from "./mediaShared";

function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 28,
      }}
    >
      <ThemedText type={TextType.M} bold style={{ color: theme.onBackground }}>
        {title}
      </ThemedText>
      {actionLabel && onAction ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onAction}
          animatePress
          hapticFeedback="selection"
          showShadow={false}
          pressedBackgroundColor={theme.primaryContainer}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 2,
            minHeight: 32,
            paddingHorizontal: 6,
            borderRadius: 8,
          }}
        >
          <ThemedText type={TextType.XSM} style={{ color: theme.primary }}>
            {actionLabel}
          </ThemedText>
          <Ionicons name="chevron-forward" size={12} color={theme.primary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function MediaToolsHome({ onOpenHelp }: { onOpenHelp: () => void }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );

  const summary = useMemo(
    () => getDownloadDashboardSummary(manager.downloads, manager.speeds),
    [manager.downloads, manager.speeds],
  );
  const mediaStats = useMemo(
    () => getDownloadedMediaStats(manager.downloads),
    [manager.downloads],
  );
  const { fileCount, totalBytes } = mediaStats;
  const libraryLines = useMemo(
    () => [
      t("mediaTools.fileCount", { count: fileCount }),
      ...(totalBytes !== null ? [formatBytes(totalBytes)] : []),
    ],
    [fileCount, t, totalBytes],
  );
  const playerLines = useMemo(() => [t("mediaTools.watchOffline")], [t]);

  const openDownloader = useCallback(
    () => router.push("/media-tools/downloader"),
    [],
  );
  const openDownloads = useCallback(
    () => router.push("/media-tools/downloads"),
    [],
  );
  const openLibrary = useCallback(
    () => router.push("/media-tools/library"),
    [],
  );
  const openPlayer = useCallback(() => router.push("/media-tools/player"), []);
  const openSettings = useCallback(
    () => router.push("/media-tools/settings"),
    [],
  );

  // Entrance animations run once on mount; they are never replayed by
  // download progress updates because the wrappers do not remount.
  const entrance = (index: number) =>
    motionSettings.entranceAnimations
      ? FadeInDown.duration(motion.duration.normal).delay(
          Math.min(
            index * motion.stagger.section,
            motion.stagger.maxDelay,
          ),
        )
      : undefined;

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("home.media-tools")}
        rightElement={
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <IconButton
              onIcon="settings-outline"
              offIcon="settings-outline"
              size={22}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.settings")}
              onPress={openSettings}
              animatePress
              hapticFeedback="selection"
              showShadow={false}
              color={theme.onBackground}
            />
            <IconButton
              onIcon="help-circle-outline"
              offIcon="help-circle-outline"
              size={22}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.help")}
              onPress={onOpenHelp}
              animatePress
              hapticFeedback="selection"
              showShadow={false}
              color={theme.onBackground}
            />
          </View>
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          gap: 16,
          paddingBottom: 32,
        }}
      >
        <Animated.View entering={entrance(0)}>
          <MediaDownloaderHeroCard onPress={openDownloader} />
        </Animated.View>
        <Animated.View entering={entrance(1)} style={{ gap: 10 }}>
          <SectionHeader
            title={t("mediaTools.downloadsSection")}
            actionLabel={t("mediaTools.viewAll")}
            onAction={openDownloads}
          />
          <DownloadManagerSummaryCard
            summary={summary}
            onPress={openDownloads}
          />
        </Animated.View>
        <Animated.View entering={entrance(2)} style={{ gap: 10 }}>
          <SectionHeader title={t("mediaTools.yourMedia")} />
          <View style={{ flexDirection: "row", gap: 12 }}>
            <MediaDashboardTile
              icon="folder-outline"
              title={t("mediaTools.library")}
              lines={libraryLines}
              onPress={openLibrary}
            />
            <MediaDashboardTile
              icon="play-circle-outline"
              title={t("mediaTools.player")}
              lines={playerLines}
              onPress={openPlayer}
            />
          </View>
        </Animated.View>
      </ScrollView>
    </ThemedView>
  );
}
