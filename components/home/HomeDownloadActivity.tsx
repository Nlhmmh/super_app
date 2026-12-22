import { memo, useEffect, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { useTheme } from "@/theme/ThemeContext";
import { getHomeDownloadActivity } from "@/utils/home/homeSummaries";

/**
 * Compact queue status inside the Media Tools card. It is the only Home
 * component subscribed to the download manager, so progress updates rerender
 * this row alone. Progress is shown only when measurable; otherwise an
 * indeterminate bar (animated only while Home is visible). Hidden when no
 * job is outstanding.
 */
function HomeDownloadActivity({
  visible,
  motionAllowed,
}: {
  visible: boolean;
  motionAllowed: boolean;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { downloads } = useDownloadManager();
  const activity = useMemo(() => getHomeDownloadActivity(downloads), [downloads]);
  const ratio = activity?.progressRatio ?? null;
  const fill = useSharedValue(0);
  const sweep = useSharedValue(0);
  const trackWidth = useSharedValue(0);
  const indeterminate = activity !== null && ratio === null;

  useEffect(() => {
    if (ratio === null) return;
    fill.value = motionAllowed
      ? withTiming(ratio, { duration: 400, easing: Easing.out(Easing.quad) })
      : ratio;
  }, [fill, motionAllowed, ratio]);

  useEffect(() => {
    if (indeterminate && visible && motionAllowed) {
      sweep.value = 0;
      sweep.value = withRepeat(
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
        -1,
        false,
      );
    } else {
      cancelAnimation(sweep);
      sweep.value = 0;
    }
    return () => cancelAnimation(sweep);
  }, [indeterminate, motionAllowed, sweep, visible]);

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: fill.value }],
  }));
  // Transform-only sweep (no per-frame layout): a 30%-wide segment travels
  // from just before the track's start to past its end.
  const sweepStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: (-0.3 + sweep.value * 1.3) * trackWidth.value,
      },
    ],
  }));

  if (!activity) return null;
  const statusLabel = t(`mediaTools.status.${activity.status}`);
  const percent = ratio === null ? null : Math.round(ratio * 100);
  const countLabel = t("home.mediaHero.queueCount", {
    count: activity.outstandingCount,
  });

  return (
    <TouchableOpacity
      animatePress
      hapticFeedback="light"
      pressCooldownMs={400}
      showShadow={false}
      accessibilityRole="button"
      accessibilityLabel={`${countLabel}. ${activity.title}, ${statusLabel}${
        percent === null ? "" : `, ${percent}%`
      }`}
      accessibilityHint={t("home.mediaHero.openQueue")}
      onPress={() =>
        router.push({
          pathname: "/media-tools/downloads",
          params: { tab: "queue" },
        })
      }
      style={[styles.row, { backgroundColor: theme.surface }]}
    >
      <Ionicons name="cloud-download" size={20} color={theme.primary} />
      <View style={styles.copy}>
        <View style={styles.line}>
          <ThemedText
            type={TextType.SM}
            bold
            numberOfLines={1}
            style={{ color: theme.text, flexShrink: 1 }}
          >
            {countLabel}
          </ThemedText>
          <ThemedText
            type={TextType.XSM}
            numberOfLines={1}
            style={{ color: theme.textTint, flexShrink: 0 }}
          >
            {percent === null ? statusLabel : `${statusLabel} · ${percent}%`}
          </ThemedText>
        </View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onLayout={(event) => {
            trackWidth.value = event.nativeEvent.layout.width;
          }}
          style={[styles.track, { backgroundColor: theme.surfaceVariant }]}
        >
          {ratio !== null ? (
            <Animated.View
              style={[
                styles.fill,
                { backgroundColor: theme.primary },
                fillStyle,
              ]}
            />
          ) : (
            <Animated.View
              style={[
                styles.sweep,
                { backgroundColor: theme.primary },
                sweepStyle,
              ]}
            />
          )}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.textTint} />
    </TouchableOpacity>
  );
}

export default memo(HomeDownloadActivity);

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  fill: {
    width: "100%",
    height: "100%",
    transformOrigin: "left",
  },
  sweep: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: "30%",
    borderRadius: 2,
  },
});
