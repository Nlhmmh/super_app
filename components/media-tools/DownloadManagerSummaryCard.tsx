import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import type { DownloadDashboardSummary } from "@/utils/media-tools/dashboardStats";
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
function DashboardDownloadProgress({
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

function DownloadManagerSummaryCard({
  summary,
  onPress,
}: {
  summary: DownloadDashboardSummary;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { current } = summary;
  const statusLabel = current
    ? t(`mediaTools.status.${current.status}`)
    : t("mediaTools.noActiveDownloads");
  const isTransferring =
    current?.status === "downloading" ||
    current?.status === "preparing" ||
    current?.status === "recovering";
  const queueLine =
    summary.downloadingCount > 0 || summary.queuedCount > 0
      ? [
          summary.downloadingCount > 0
            ? t("mediaTools.downloadingCount", {
                count: summary.downloadingCount,
              })
            : null,
          summary.queuedCount > 0
            ? t("mediaTools.queuedCount", { count: summary.queuedCount })
            : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : statusLabel;
  const sizeLine =
    current &&
    typeof current.expectedBytes === "number" &&
    current.expectedBytes > 0
      ? `${formatBytes(current.downloadedBytes)} / ${formatBytes(current.expectedBytes)}`
      : null;
  const speedLine =
    summary.speedBytesPerSecond !== null
      ? `${formatBytes(summary.speedBytesPerSecond)}/s`
      : null;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={t("mediaTools.downloads")}
      onPress={onPress}
      animatePress
      activeOpacity={1}
      hapticFeedback="light"
      showShadow={false}
      pressedBackgroundColor={theme.secondaryContainer}
      style={{
        borderRadius: 18,
        padding: 14,
        gap: 8,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Ionicons
          name="cloud-download-outline"
          size={20}
          color={theme.primary}
        />
        <ThemedText
          type={TextType.M}
          bold
          style={{ flex: 1, color: theme.onSecondaryContainer }}
        >
          {t("mediaTools.downloads")}
        </ThemedText>
        <Ionicons
          name="chevron-forward"
          size={16}
          color={theme.onSecondaryContainer}
        />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {summary.downloadingCount > 0 && (
          <ActiveDownloadIndicator color={theme.primary} />
        )}
        <ThemedText
          type={TextType.XSM}
          oneLineMode
          style={{ color: theme.textTint, flex: 1 }}
        >
          {queueLine}
        </ThemedText>
      </View>
      {current && (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ThemedText
              type={TextType.SM}
              oneLineMode
              style={{
                flex: 1,
                minWidth: 0,
                color: theme.onSecondaryContainer,
              }}
            >
              {current.filename}
            </ThemedText>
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
              color={theme.primary}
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
                style={{ color: theme.textTint, flex: 1 }}
              >
                {sizeLine ?? statusLabel}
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
