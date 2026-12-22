import { ThemedView } from "@/components/ThemedView";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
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
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

type AnchorRect = { x: number; y: number; width: number; height: number };

/**
 * Floating popover anchored under a toolbar control (shared by the sort and
 * filter menus). Renders in a transparent Modal without dimming the screen,
 * so it sits above music cards and is never clipped by list containers. It
 * opens below the anchor, flips above when space runs out, stays inside the
 * screen and safe area, and scrolls internally when the content is taller
 * than the available space.
 */
export default function AnchoredPopover({
  open,
  onClose,
  anchorRef,
  preferredWidth = 272,
  estimatedContentHeight = 340,
  children,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<ComponentRef<typeof View> | null>;
  preferredWidth?: number;
  estimatedContentHeight?: number;
  children: ReactNode;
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

  // Measure the anchor each time the popover opens; a missing or zero-sized
  // anchor (unmounted/off-screen control) closes it instead. onClose is read
  // through a ref so a parent re-render never re-measures mid-open.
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

  const popoverWidth = Math.min(preferredWidth, windowWidth - 24);
  const spaceBelow =
    windowHeight - insets.bottom - (anchorRect.y + anchorRect.height) - 8;
  const spaceAbove = anchorRect.y - insets.top - 8;
  const openAbove =
    spaceBelow < estimatedContentHeight && spaceAbove > spaceBelow;
  const availableHeight = Math.max(120, openAbove ? spaceAbove : spaceBelow);
  const popoverHeight = Math.min(estimatedContentHeight, availableHeight);
  const top = openAbove
    ? anchorRect.y - popoverHeight - 4
    : anchorRect.y + anchorRect.height + 4;
  const left = Math.min(
    Math.max(anchorRect.x, 12),
    windowWidth - popoverWidth - 12,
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
              width: popoverWidth,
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
            <ScrollView
              style={{ maxHeight: Math.max(96, availableHeight) }}
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          </ThemedView>
        </Animated.View>
      </View>
    </Modal>
  );
}
