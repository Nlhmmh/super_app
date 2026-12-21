import IconButton from "@/components/IconButton";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import { Ionicons } from "@expo/vector-icons";
import { memo, useEffect, useState, type ReactNode } from "react";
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
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

export type MusicActionSheetItem = {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  destructive?: boolean;
};

type MusicActionSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Compact artwork + text block; it shares a row with the close button. */
  header: ReactNode;
  /** Related actions are grouped into separate rounded sections. */
  groups?: readonly (readonly MusicActionSheetItem[])[];
  /** Custom body (e.g. the queue) shown instead of action groups. */
  children?: ReactNode;
};

/**
 * Bottom action sheet for the music module. The backdrop fades with timing
 * and the sheet settles with a spring; it stays mounted until the exit
 * animation finishes. Honors the global motion preference.
 */
function MusicActionSheet({
  open,
  onClose,
  header,
  groups = [],
  children,
}: MusicActionSheetProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { enabled } = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [mounted, setMounted] = useState(open);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (open) {
      setMounted(true);
      progress.value = enabled
        ? withSpring(1, motion.music.playerSpring)
        : 1;
      return;
    }
    if (!enabled) {
      progress.value = 0;
      setMounted(false);
      return;
    }
    progress.value = withTiming(
      0,
      { duration: motion.duration.fast, easing: Easing.in(Easing.quad) },
      (finished) => {
        "worklet";
        if (finished) scheduleOnRN(setMounted, false);
      },
    );
  }, [enabled, open, progress]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, progress.value)),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * windowHeight * 0.5 }],
    opacity: Math.min(1, progress.value * 1.5),
  }));

  if (!mounted) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(0,0,0,0.5)" },
            backdropStyle,
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("general.close")}
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View
          style={[
            {
              maxHeight: "85%",
              backgroundColor: theme.background,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              paddingTop: 8,
              paddingHorizontal: 12,
              paddingBottom: Math.max(insets.bottom, 12),
            },
            sheetStyle,
          ]}
        >
          <View
            style={{
              alignSelf: "center",
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: theme.outlineVariant,
              marginBottom: 8,
            }}
          />
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>{header}</View>
            <IconButton
              onIcon="close"
              offIcon="close"
              size={22}
              touchTargetSize={44}
              accessibilityLabel={t("general.close")}
              onPress={onClose}
              animatePress
              showShadow={false}
              color={theme.onBackground}
            />
          </View>
          {children ? (
            <View style={{ paddingTop: 10, flexShrink: 1 }}>{children}</View>
          ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 10, paddingTop: 10 }}
          >
            {groups.map((group, groupIndex) => (
              <ThemedView
                key={groupIndex}
                style={{
                  borderRadius: 16,
                  overflow: "hidden",
                  backgroundColor: theme.secondaryContainer,
                }}
              >
                {group.map((item, itemIndex) => {
                  const tint = item.destructive ? theme.error : theme.primary;
                  return (
                    <TouchableOpacity
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                      onPress={item.onPress}
                      animatePress
                      hapticFeedback="light"
                      showShadow={false}
                      pressedBackgroundColor={theme.surfaceVariant}
                      style={{
                        minHeight: 52,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 14,
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderTopWidth: itemIndex === 0 ? 0 : StyleSheet.hairlineWidth,
                        borderTopColor: theme.outlineVariant,
                        backgroundColor: "transparent",
                      }}
                    >
                      <Ionicons name={item.icon} size={22} color={tint} />
                      <ThemedText
                        type={TextType.M}
                        style={{
                          flex: 1,
                          color: item.destructive
                            ? theme.error
                            : theme.onBackground,
                        }}
                      >
                        {item.label}
                      </ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </ThemedView>
            ))}
          </ScrollView>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

export default memo(MusicActionSheet);
