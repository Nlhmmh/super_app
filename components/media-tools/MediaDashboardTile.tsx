import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

/**
 * Compact full-width navigation row on the Media Tools home (Video Player).
 * Secondary lines fade individually when their value changes so live values
 * never replay an entrance for the whole card.
 */
function MediaDashboardTile({
  icon,
  title,
  lines,
  onPress,
  accessibilityLabel,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  lines: string[];
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { pressAnimations } = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, ...lines].join(", ")}
      onPress={onPress}
      animatePress
      activeOpacity={1}
      hapticFeedback="light"
      showShadow={false}
      pressedBackgroundColor={theme.secondaryContainer}
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.surface,
        }}
      >
        <Ionicons name={icon} size={21} color={theme.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText
          type={TextType.M}
          bold
          numberOfLines={1}
          style={{ color: theme.onSecondaryContainer, lineHeight: 20 }}
        >
          {title}
        </ThemedText>
        {lines.map((line, index) => (
          <Animated.View
            key={`${index}-${line}`}
            entering={
              pressAnimations
                ? FadeIn.duration(motion.duration.fast)
                : undefined
            }
          >
            <ThemedText
              type={TextType.XSM}
              numberOfLines={2}
              style={{ color: theme.textTint, lineHeight: 15 }}
            >
              {line}
            </ThemedText>
          </Animated.View>
        ))}
      </View>
      <Ionicons
        name="chevron-forward"
        size={16}
        color={theme.onSecondaryContainer}
      />
    </TouchableOpacity>
  );
}

export default memo(MediaDashboardTile);
