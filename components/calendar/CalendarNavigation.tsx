import PressedButton from "@/components/PressedButton";
import { Ionicons } from "@expo/vector-icons";
import { memo, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { type IoniconName, useCalendarDisplay } from "./CalendarDisplayContext";
import type { CalendarTab } from "./calendarShared";

const PRIMARY: readonly [CalendarTab, string][] = [
  ["month", "calendar.month"],
  ["year", "calendar.year"],
  ["today", "calendar.today"],
];
const SECONDARY: readonly [CalendarTab, string, IoniconName][] = [
  ["convert", "calendar.converter", "swap-horizontal"],
  ["events", "calendar.events", "bookmark-outline"],
  ["holidays", "calendar.holidays", "ribbon-outline"],
];
const SEGMENT_PADDING = 3;

/** Compact two-tier navigation: segmented primary views + secondary tools. */
function CalendarNavigation({
  tab,
  onChange,
}: {
  tab: CalendarTab;
  onChange: (tab: CalendarTab) => void;
}) {
  const { t } = useTranslation();
  const { palette, transitionMs } = useCalendarDisplay();
  const [trackWidth, setTrackWidth] = useState(0);
  const primaryIndex = PRIMARY.findIndex(([key]) => key === tab);
  const segmentWidth = trackWidth > 0 ? (trackWidth - SEGMENT_PADDING * 2) / 3 : 0;
  const offset = useSharedValue(0);
  const visible = useSharedValue(primaryIndex >= 0 ? 1 : 0);

  useEffect(() => {
    const config = { duration: transitionMs };
    if (primaryIndex >= 0) {
      offset.value = withTiming(primaryIndex * segmentWidth, config);
    }
    visible.value = withTiming(primaryIndex >= 0 ? 1 : 0, config);
  }, [offset, primaryIndex, segmentWidth, transitionMs, visible]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: visible.value,
    transform: [{ translateX: offset.value }],
  }));

  return (
    <View style={styles.container}>
      <View
        accessibilityRole="tablist"
        onLayout={(event: LayoutChangeEvent) =>
          setTrackWidth(event.nativeEvent.layout.width)
        }
        style={[styles.segmented, { backgroundColor: palette.surfaceRaised, borderColor: palette.border }]}
      >
        {segmentWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.indicator,
              { width: segmentWidth, backgroundColor: palette.primary },
              indicatorStyle,
            ]}
          />
        )}
        {PRIMARY.map(([key, label]) => {
          const selected = tab === key;
          return (
            <PressedButton
              key={key}
              animatePress
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t(label)}
              onPress={() => onChange(key)}
              style={styles.segment}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.segmentLabel,
                  { color: selected ? palette.selectedText : palette.text },
                ]}
              >
                {t(label)}
              </Text>
            </PressedButton>
          );
        })}
      </View>
      <View style={styles.secondaryRow}>
        {SECONDARY.map(([key, label, icon]) => {
          const selected = tab === key;
          return (
            <PressedButton
              key={key}
              animatePress
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t(label)}
              onPress={() => onChange(key)}
              style={[
                styles.secondary,
                {
                  backgroundColor: selected ? palette.primary : palette.surfaceRaised,
                  borderColor: selected ? palette.primary : palette.border,
                },
              ]}
            >
              <Ionicons
                name={icon}
                size={15}
                color={selected ? palette.selectedText : palette.primary}
              />
              <Text
                numberOfLines={2}
                style={[
                  styles.secondaryLabel,
                  { color: selected ? palette.selectedText : palette.text },
                ]}
              >
                {t(label)}
              </Text>
            </PressedButton>
          );
        })}
      </View>
    </View>
  );
}

export default memo(CalendarNavigation);

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  segmented: {
    minHeight: 44,
    flexDirection: "row",
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SEGMENT_PADDING,
  },
  indicator: {
    position: "absolute",
    top: SEGMENT_PADDING,
    bottom: SEGMENT_PADDING,
    left: SEGMENT_PADDING,
    borderRadius: 11,
  },
  segment: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  secondaryRow: {
    flexDirection: "row",
    gap: 6,
  },
  secondary: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  secondaryLabel: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
});
