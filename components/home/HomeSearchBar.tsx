import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import IconButton from "@/components/IconButton";
import TouchableOpacity from "@/components/PressedButton";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { motion } from "@/theme/motion";
import { HOME_RADIUS } from "./homeShared";

type Props = {
  scrollOffset: SharedValue<number>;
  /** JS mirror of the scroll-to-top threshold (for touch/a11y routing). */
  scrolled: boolean;
  animate: boolean;
  onOpenSearch: () => void;
  onCustomize: () => void;
  onScrollToTop: () => void;
};

const SLOT_SIZE = 44;
/** Distance after which the stuck search surface shows its divider. */
const STUCK_OFFSET = 56;

/**
 * Sticky global search. The trailing slot has a fixed footprint: it shows
 * dashboard customization at the top and cross-fades to scroll-to-top once
 * scrolled, so the field never changes width.
 */
function HomeSearchBar({
  scrollOffset,
  scrolled,
  animate,
  onOpenSearch,
  onCustomize,
  onScrollToTop,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const progressFor = (offset: number) => {
    "worklet";
    if (!animate) {
      return offset >= motion.scroll.scrollToTopThreshold ? 1 : 0;
    }
    return Math.max(
      0,
      Math.min((offset - motion.scroll.scrollToTopThreshold) / 80, 1),
    );
  };
  const customizeStyle = useAnimatedStyle(() => {
    const progress = progressFor(scrollOffset.value);
    return {
      opacity: 1 - progress,
      transform: [{ scale: 1 - progress * 0.15 }],
    };
  });
  const scrollTopStyle = useAnimatedStyle(() => {
    const progress = progressFor(scrollOffset.value);
    return {
      opacity: progress,
      transform: [{ scale: 0.85 + progress * 0.15 }],
    };
  });
  const dividerStyle = useAnimatedStyle(() => ({
    opacity: Math.max(
      0,
      Math.min((scrollOffset.value - STUCK_OFFSET) / 24, 1),
    ),
  }));

  return (
    <View style={[styles.surface, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.field,
          {
            backgroundColor: theme.surfaceVariant,
          },
        ]}
      >
        <TouchableOpacity
          animatePress
          hapticFeedback="light"
          pressCooldownMs={400}
          showShadow={false}
          accessibilityRole="search"
          accessibilityLabel={t("featurePreferences.searchTitle")}
          accessibilityHint={t("featurePreferences.searchPlaceholder")}
          onPress={onOpenSearch}
          style={styles.searchPress}
        >
          <Ionicons name="search" size={20} color={theme.onSurfaceVariant} />
          <ThemedText
            numberOfLines={1}
            style={{ flex: 1, color: theme.onSurfaceVariant }}
          >
            {t("featurePreferences.searchPlaceholder")}
          </ThemedText>
        </TouchableOpacity>
        <View
          style={[styles.divider, { backgroundColor: theme.outlineVariant }]}
        />
        <View style={styles.slot}>
          <Animated.View
            pointerEvents={scrolled ? "none" : "auto"}
            accessibilityElementsHidden={scrolled}
            importantForAccessibility={scrolled ? "no-hide-descendants" : "auto"}
            style={[StyleSheet.absoluteFill, customizeStyle]}
          >
            <IconButton
              onIcon="options-outline"
              offIcon="options-outline"
              size={20}
              color={theme.primary}
              accessibilityLabel={t("home.customizeDashboard")}
              hapticFeedback="light"
              showShadow={false}
              onPress={onCustomize}
              style={styles.slotButton}
            />
          </Animated.View>
          <Animated.View
            pointerEvents={scrolled ? "auto" : "none"}
            accessibilityElementsHidden={!scrolled}
            importantForAccessibility={scrolled ? "auto" : "no-hide-descendants"}
            style={[StyleSheet.absoluteFill, scrollTopStyle]}
          >
            <IconButton
              onIcon="arrow-up"
              offIcon="arrow-up"
              size={20}
              variant="primary"
              accessibilityLabel={t("home.scrollToTop")}
              animatePress
              showShadow={false}
              onPress={onScrollToTop}
              style={[
                styles.slotButton,
                { backgroundColor: theme.primaryContainer },
              ]}
            />
          </Animated.View>
        </View>
      </View>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.stuckDivider,
          { backgroundColor: theme.outlineVariant },
          dividerStyle,
        ]}
      />
    </View>
  );
}

export default memo(HomeSearchBar);

const styles = StyleSheet.create({
  surface: {
    paddingVertical: 8,
  },
  field: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: HOME_RADIUS.secondary,
    paddingLeft: 4,
    paddingRight: 4,
  },
  searchPress: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: HOME_RADIUS.secondary,
    backgroundColor: "transparent",
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
  },
  slot: {
    width: SLOT_SIZE + 4,
    height: SLOT_SIZE + 4,
    flexShrink: 0,
  },
  slotButton: {
    width: SLOT_SIZE + 4,
    height: SLOT_SIZE + 4,
    borderRadius: (SLOT_SIZE + 4) / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  stuckDivider: {
    position: "absolute",
    left: -16,
    right: -16,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
