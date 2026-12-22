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
 * Compact dashboard tile used by the two-up "Your media" grid. Secondary
 * lines fade individually when their value changes so live counts never
 * replay an entrance for the whole card.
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
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      animatePress
      activeOpacity={1}
      hapticFeedback="light"
      showShadow={false}
      pressedBackgroundColor={theme.secondaryContainer}
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 128,
        borderRadius: 18,
        padding: 14,
        justifyContent: "space-between",
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
        }}
      >
        <Ionicons name={icon} size={22} color={theme.primary} />
        <Ionicons
          name="open-outline"
          size={15}
          color={theme.onSecondaryContainer}
        />
      </View>
      <View style={{ gap: 2, marginTop: 12 }}>
        <ThemedText
          type={TextType.SM}
          bold
          style={{ color: theme.onSecondaryContainer }}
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
              oneLineMode
              style={{ color: theme.textTint }}
            >
              {line}
            </ThemedText>
          </Animated.View>
        ))}
      </View>
    </TouchableOpacity>
  );
}

export default memo(MediaDashboardTile);
