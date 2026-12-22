import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import type {
  DownloadDashboardSummary,
  DownloadedMediaStats,
} from "@/utils/media-tools/dashboardStats";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "expo-router";
import { memo, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, AppState, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { formatBytes } from "./mediaShared";

/**
 * Progress bar isolated from the rest of the dashboard: it only re-renders
 * for its own download and animates the fill with a UI-thread transform
 * (never width) between the real progress updates.
 */
export function DashboardDownloadProgress({
  ratio,
  color,
  trackColor,
}: {
  ratio: number | null;
  color: string;
  trackColor: string;
}) {
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { pressAnimations } = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const progress = useSharedValue(ratio ?? 0);
  useEffect(() => {
    const target = ratio ?? 0;
    progress.value = pressAnimations
      ? withTiming(target, {
          duration: motion.duration.normal,
          easing: Easing.out(Easing.quad),
        })
      : target;
  }, [pressAnimations, progress, ratio]);
  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: progress.value }],
  }));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        height: 5,
        borderRadius: 2.5,
        overflow: "hidden",
        backgroundColor: trackColor,
      }}
    >
      <Animated.View
        style={[
          {
            width: "100%",
            height: "100%",
            borderRadius: 2.5,
            backgroundColor: color,
            transformOrigin: "left",
          },
          fillStyle,
        ]}
      />
    </View>
  );
}

/**
 * Gentle pulse beside an actively downloading job. Runs only while the
 * screen is focused, the app is foregrounded and motion is enabled.
 */
function ActiveDownloadIndicator({ color }: { color: string }) {
  const isFocused = useIsFocused();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { pressAnimations } = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setAppActive(state === "active"),
    );
    return () => subscription.remove();
  }, []);
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!pressAnimations || !isFocused || !appActive) {
      cancelAnimation(pulse);
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withTiming(0.35, {
        duration: motion.duration.slow,
        easing: Easing.inOut(Easing.quad),
      }),
      -1,
      true,
    );
    return () => {
      cancelAnimation(pulse);
      pulse.value = 1;
    };
  }, [appActive, isFocused, pressAnimations, pulse]);
  const dotStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View
      style={[
        {
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: color,
        },
        dotStyle,
      ]}
    />
  );
}

/**
 * Unified Downloads entry on the Media Tools home. While jobs are
 * outstanding it describes the current one (title, status, real progress,
 * speed and how many others remain) and opens the Queue tab; otherwise it
 * shows the downloaded file count and storage and opens the Library.
 */
function DownloadManagerSummaryCard({
  summary,
  mediaStats,
  outstandingCount,
  onPress,
}: {
  summary: DownloadDashboardSummary;
  mediaStats: DownloadedMediaStats;
  outstandingCount: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const current = outstandingCount > 0 ? summary.current : null;
  const isTransferring =
    current?.status === "downloading" ||
    current?.status === "preparing" ||
    current?.status === "recovering" ||
    current?.status === "processing" ||
    current?.status === "finalizing";
  const libraryLine = [
    t("mediaTools.fileCount", { count: mediaStats.fileCount }),
    mediaStats.totalBytes !== null ? formatBytes(mediaStats.totalBytes) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const remainingCount = Math.max(0, outstandingCount - 1);
  const sizeLine =
    current &&
    typeof current.expectedBytes === "number" &&
    current.expectedBytes > 0
      ? `${formatBytes(current.downloadedBytes)} / ${formatBytes(current.expectedBytes)}`
      : null;
  const speedLine =
    current?.status === "downloading" && summary.speedBytesPerSecond !== null
      ? `${formatBytes(summary.speedBytesPerSecond)}/s`
      : null;
  const accessibilityLabel = [
    t("mediaTools.downloads"),
    current
      ? `${current.filename}, ${t(`mediaTools.status.${current.status}`)}${
          summary.progressPercent !== null ? `, ${summary.progressPercent}%` : ""
        }`
      : libraryLine,
    current && remainingCount > 0
      ? t("mediaTools.downloadsUi.moreInQueue", { count: remainingCount })
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={
        outstandingCount > 0
          ? t("mediaTools.downloadsUi.openQueueHint")
          : t("mediaTools.downloadsUi.openLibraryHint")
      }
      onPress={onPress}
      animatePress
      activeOpacity={1}
      hapticFeedback="light"
      showShadow={false}
      pressedBackgroundColor={theme.secondaryContainer}
      style={{
        borderRadius: 18,
        padding: 14,
        gap: 10,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.primaryContainer,
          }}
        >
          <Ionicons
            name="cloud-download-outline"
            size={21}
            color={theme.onPrimaryContainer}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText
            type={TextType.M}
            bold
            numberOfLines={1}
            style={{ color: theme.onSecondaryContainer, lineHeight: 20 }}
          >
            {t("mediaTools.downloads")}
          </ThemedText>
          <ThemedText
            type={TextType.XSM}
            numberOfLines={2}
            style={{ color: theme.textTint, lineHeight: 15 }}
          >
            {current ? t("mediaTools.downloadsDescription") : libraryLine}
          </ThemedText>
        </View>
        {outstandingCount > 0 ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              paddingHorizontal: 8,
              height: 24,
              borderRadius: 12,
              backgroundColor: theme.primaryContainer,
            }}
          >
            {summary.downloadingCount > 0 ? (
              <ActiveDownloadIndicator color={theme.primary} />
            ) : null}
            <ThemedText
              type={TextType.XSM}
              bold
              style={{
                color: theme.onPrimaryContainer,
                lineHeight: 14,
                fontVariant: ["tabular-nums"],
              }}
            >
              {t("mediaTools.downloadsUi.activeCount", {
                count: outstandingCount,
              })}
            </ThemedText>
          </View>
        ) : null}
        <Ionicons
          name="chevron-forward"
          size={16}
          color={theme.onSecondaryContainer}
        />
      </View>
      {current && (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <ThemedText
                type={TextType.SM}
                oneLineMode
                style={{ color: theme.onSecondaryContainer, lineHeight: 18 }}
              >
                {current.filename}
              </ThemedText>
              <ThemedText
                type={TextType.XSM}
                oneLineMode
                style={{ color: theme.textTint, lineHeight: 16 }}
              >
                {t(`mediaTools.status.${current.status}`)}
                {remainingCount > 0
                  ? ` · ${t("mediaTools.downloadsUi.moreInQueue", {
                      count: remainingCount,
                    })}`
                  : ""}
              </ThemedText>
            </View>
            {summary.progressPercent !== null ? (
              <ThemedText
                type={TextType.SM}
                bold
                style={{ color: theme.primary, fontVariant: ["tabular-nums"] }}
              >
                {summary.progressPercent}%
              </ThemedText>
            ) : isTransferring ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : null}
          </View>
          {summary.progressRatio !== null && (
            <DashboardDownloadProgress
              ratio={summary.progressRatio}
              color={
                current.status === "downloading"
                  ? theme.primary
                  : theme.outline
              }
              trackColor={theme.surfaceVariant}
            />
          )}
          {(sizeLine || speedLine) && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <ThemedText
                type={TextType.XSM}
                oneLineMode
                style={{
                  color: theme.textTint,
                  flex: 1,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {sizeLine ?? ""}
              </ThemedText>
              {speedLine ? (
                <ThemedText
                  type={TextType.XSM}
                  style={{
                    color: theme.textTint,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {speedLine}
                </ThemedText>
              ) : null}
            </View>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

export default memo(DownloadManagerSummaryCard);
