import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { motion } from "@/theme/motion";
import {
  DOWNLOADS_TABS,
  type DownloadsTab,
} from "@/utils/media-tools/downloadsView";
import { memo, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useDownloadsMotion } from "./shared";

/** Compact segmented control with one sliding selection indicator. */
function DownloadsTabs({
  value,
  onChange,
  queueCount,
}: {
  value: DownloadsTab;
  onChange: (tab: DownloadsTab) => void;
  queueCount: number;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { enabled } = useDownloadsMotion();
  const [segmentWidth, setSegmentWidth] = useState(0);
  const index = DOWNLOADS_TABS.indexOf(value);
  const position = useSharedValue(index);
  useEffect(() => {
    position.value = enabled ? withSpring(index, motion.spring.tab) : index;
  }, [enabled, index, position]);
  const indicatorStyle = useAnimatedStyle(
    () => ({
      width: segmentWidth,
      transform: [{ translateX: position.value * segmentWidth }],
    }),
    [segmentWidth],
  );

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) =>
        setSegmentWidth(
          (event.nativeEvent.layout.width - 6) / DOWNLOADS_TABS.length,
        )
      }
      style={{
        flexDirection: "row",
        padding: 3,
        borderRadius: 16,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              top: 3,
              bottom: 3,
              left: 3,
              borderRadius: 13,
              backgroundColor: theme.background,
              shadowColor: theme.shadow,
              shadowOpacity: 0.08,
              shadowRadius: 4,
              shadowOffset: { width: 0, height: 1 },
              elevation: 1,
            },
            indicatorStyle,
          ]}
        />
      ) : null}
      {DOWNLOADS_TABS.map((tab) => {
        const selected = tab === value;
        const label = t(`mediaTools.downloadsUi.tabs.${tab}`);
        const showCount = tab === "queue" && queueCount > 0;
        return (
          <TouchableOpacity
            key={tab}
            accessibilityRole="tab"
            accessibilityLabel={
              showCount
                ? t("mediaTools.downloadsUi.queueTabLabel", {
                    count: queueCount,
                  })
                : label
            }
            accessibilityState={{ selected }}
            onPress={() => onChange(tab)}
            hapticFeedback="selection"
            showShadow={false}
            pressedBackgroundColor="transparent"
            style={{
              flex: 1,
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              paddingHorizontal: 6,
              borderRadius: 13,
              backgroundColor: "transparent",
            }}
          >
            <ThemedText
              type={TextType.SM}
              bold={selected}
              numberOfLines={2}
              style={{
                textAlign: "center",
                flexShrink: 1,
                lineHeight: 17,
                color: selected ? theme.onBackground : theme.onSurfaceVariant,
              }}
            >
              {label}
            </ThemedText>
            {showCount ? (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{
                  minWidth: 20,
                  height: 20,
                  paddingHorizontal: 5,
                  borderRadius: 10,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: theme.primary,
                }}
              >
                <ThemedText
                  type={TextType.XSM}
                  bold
                  style={{
                    color: theme.onPrimary,
                    lineHeight: 14,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {queueCount > 99 ? "99+" : queueCount}
                </ThemedText>
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default memo(DownloadsTabs);
