import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import type { labelValuePair } from "@/utils/models";
import { Ionicons } from "@expo/vector-icons";
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

type AnchorRect = { x: number; y: number; width: number; height: number };

const SORT_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  newest: "calendar-outline",
  oldest: "calendar-clear-outline",
  "name-asc": "arrow-down-outline",
  "name-desc": "arrow-up-outline",
  artist: "person-outline",
  duration: "time-outline",
};

/**
 * Floating single-column sort menu anchored under a toolbar control.
 * Renders in a transparent Modal (no screen dimming) so it sits above music
 * cards and is never clipped by list containers. It opens below the anchor,
 * flips above it when space runs out, and scrolls internally when needed.
 */
export default function MusicSortMenu({
  open,
  onClose,
  anchorRef,
  options,
  selectedValue,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<ComponentRef<typeof View> | null>;
  options: labelValuePair[];
  selectedValue: string;
  onSelect: (value: string) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { enabled } = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );

  const [mounted, setMounted] = useState(open);
  const [anchorRect, setAnchorRect] = useState<AnchorRect | null>(null);
  const progress = useSharedValue(open ? 1 : 0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) {
      setMounted(true);
      // First open: wait for the anchor measurement so the card never
      // animates from a stale position. Later opens reuse the last rect,
      // which the measure effect refreshes in the same frame.
      if (!anchorRect) return;
      progress.value = enabled
        ? withTiming(1, { duration: motion.duration.fast })
        : 1;
      return;
    }
    if (!mounted) return;
    if (enabled) {
      progress.value = withTiming(
        0,
        { duration: motion.duration.press },
        (finished) => {
          "worklet";
          if (finished) scheduleOnRN(setMounted, false);
        },
      );
    } else {
      progress.value = 0;
      setMounted(false);
    }
  }, [anchorRect, enabled, mounted, open, progress]);

  // Measure the anchor each time the menu opens; a missing or zero-sized
  // anchor (unmounted/off-screen control) closes the menu instead. onClose
  // is read through a ref so a parent re-render never re-measures mid-open.
  useEffect(() => {
    if (!open) return;
    const node = anchorRef.current;
    if (!node) {
      onCloseRef.current();
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      if (!width || !height) {
        onCloseRef.current();
        return;
      }
      setAnchorRect((previous) =>
        previous &&
        previous.x === x &&
        previous.y === y &&
        previous.width === width &&
        previous.height === height
          ? previous
          : { x, y, width, height },
      );
    });
  }, [anchorRef, open, windowHeight, windowWidth]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateY: (1 - progress.value) * -6 },
      { scale: 0.97 + progress.value * 0.03 },
    ],
  }));

  if (!mounted || !anchorRect) return null;

  const menuWidth = Math.min(272, windowWidth - 24);
  // Estimated from the fixed row/heading metrics; the card is never
  // re-measured after layout, so opening cannot shift its position.
  const estimatedHeight = 40 + options.length * 44 + 12;
  const spaceBelow =
    windowHeight - insets.bottom - (anchorRect.y + anchorRect.height) - 8;
  const spaceAbove = anchorRect.y - insets.top - 8;
  const openAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
  const availableHeight = Math.max(120, openAbove ? spaceAbove : spaceBelow);
  const menuHeight = Math.min(estimatedHeight, availableHeight);
  const top = openAbove
    ? anchorRect.y - menuHeight - 4
    : anchorRect.y + anchorRect.height + 4;
  const left = Math.min(
    Math.max(anchorRect.x, 12),
    windowWidth - menuWidth - 12,
  );

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("general.close")}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          style={[
            {
              position: "absolute",
              top,
              left,
              width: menuWidth,
              borderRadius: 16,
              ...commonStyles.lightShadow,
            },
            cardStyle,
          ]}
        >
          <ThemedView
            style={{
              borderRadius: 16,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
              overflow: "hidden",
            }}
          >
            <ThemedText
              type={TextType.XSM}
              style={{
                color: theme.textTint,
                paddingHorizontal: 14,
                paddingTop: 12,
                paddingBottom: 2,
                textTransform: "uppercase",
                letterSpacing: 0.6,
              }}
            >
              {t("music.sort-by")}
            </ThemedText>
            <ScrollView
              style={{ maxHeight: Math.max(96, availableHeight - 48) }}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: 6,
                paddingTop: 4,
                paddingBottom: 6,
              }}
            >
              {options.map((option) => {
                const selected = option.value === selectedValue;
                return (
                  <TouchableOpacity
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityLabel={option.label}
                    accessibilityState={{
                      selected,
                      checked: selected,
                    }}
                    onPress={() => onSelect(option.value)}
                    animatePress
                    hapticFeedback="selection"
                    showShadow={false}
                    pressedBackgroundColor={theme.primaryContainer}
                    style={{
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      paddingHorizontal: 10,
                      borderRadius: 10,
                      backgroundColor: selected
                        ? theme.primaryContainer
                        : "transparent",
                    }}
                  >
                    <Ionicons
                      name={SORT_ICONS[option.value] ?? "swap-vertical-outline"}
                      size={18}
                      color={selected ? theme.primary : theme.textTint}
                    />
                    <ThemedText
                      type={TextType.SM}
                      oneLineMode
                      style={{
                        flex: 1,
                        minWidth: 0,
                        color: selected
                          ? theme.onPrimaryContainer
                          : theme.onSurface,
                      }}
                    >
                      {option.label}
                    </ThemedText>
                    {selected && (
                      <Animated.View
                        entering={FadeIn.duration(motion.duration.fast)}
                      >
                        <Ionicons
                          name="checkmark"
                          size={18}
                          color={theme.primary}
                        />
                      </Animated.View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </ThemedView>
        </Animated.View>
      </View>
    </Modal>
  );
}
