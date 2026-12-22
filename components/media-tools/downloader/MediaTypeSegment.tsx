import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

export type MediaTypeOption = {
  key: "video" | "audio";
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  disabled: boolean;
};

/** Equal-width Video/Audio segment with one sliding selection indicator. */
export default function MediaTypeSegment({
  value,
  options,
  onChange,
  label,
}: {
  label: string;
  value: "video" | "audio";
  options: MediaTypeOption[];
  onChange: (value: "video" | "audio") => void;
}) {
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { pressAnimations } = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;
  const index = Math.max(
    0,
    options.findIndex((option) => option.key === value),
  );
  const position = useSharedValue(index);
  const segmentWidth = options.length
    ? Math.max(0, (width - 6) / options.length)
    : 0;

  useEffect(() => {
    position.value = pressAnimations
      ? withSpring(index, motion.spring.responsive)
      : index;
  }, [index, position, pressAnimations]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * segmentWidth }],
  }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(event) => {
        const { width: nextWidth, height: nextHeight } =
          event.nativeEvent.layout;
        setSize((current) =>
          current.width === nextWidth && current.height === nextHeight
            ? current
            : { width: nextWidth, height: nextHeight },
        );
      }}
      style={{
        flexDirection: "row",
        padding: 3,
        borderRadius: 14,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      {width > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              top: 3,
              left: 3,
              width: segmentWidth,
              height: Math.max(0, height - 6),
              borderRadius: 11,
              backgroundColor: theme.primaryContainer,
            },
            indicatorStyle,
          ]}
        />
      )}
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <TouchableOpacity
            key={option.key}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{
              selected,
              checked: selected,
              disabled: option.disabled,
            }}
            disabled={option.disabled}
            onPress={() => onChange(option.key)}
            animatePress
            hapticFeedback="selection"
            showShadow={false}
            pressedBackgroundColor="transparent"
            style={{
              flex: 1,
              minHeight: 42,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              borderRadius: 11,
              opacity: option.disabled ? 0.4 : 1,
            }}
          >
            <Ionicons
              name={option.icon}
              size={16}
              color={
                selected ? theme.onPrimaryContainer : theme.onSecondaryContainer
              }
            />
            <ThemedText
              type={TextType.SM}
              bold={selected}
              style={{
                color: selected
                  ? theme.onPrimaryContainer
                  : theme.onSecondaryContainer,
              }}
            >
              {option.label}
            </ThemedText>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
