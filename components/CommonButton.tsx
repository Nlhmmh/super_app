import { TextType, ThemedText } from "@/components/ThemedText";
import PressedButton from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { type StyleProp, type ViewStyle } from "react-native";
import type { HapticFeedbackType } from "@/utils/haptics";
import { useState } from "react";
import { useEffect, type PropsWithChildren } from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import AnimatedFeatureIcon from "@/components/animations/AnimatedFeatureIcon";
import { ActivityIndicator } from "react-native";
import {
  getButtonPalette,
  getButtonSize,
  type ButtonSize,
  type TextButtonVariant,
} from "@/theme/buttonTokens";

type Props = {
  iconName?: keyof typeof Ionicons.glyphMap;
  text: string;
  onPress: () => void;
  variant?: TextButtonVariant;
  size?: ButtonSize;
  iconSize?: number;
  textType?: TextType;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  loading?: boolean;
  selected?: boolean;
  accessibilityLabel?: string;
  showShadow?: boolean;
  textColor?: string;
  iconColor?: string;
  bold?: boolean;
  oneLineMode?: boolean;
  animatePress?: boolean;
  animateIcon?: boolean;
  featureId?: string;
  hapticFeedback?: HapticFeedbackType;
  pressedBackgroundColor?: string;
  pressCooldownMs?: number;
};

const CommonButton = ({
  iconName,
  text,
  onPress,
  variant = "primary",
  size = "medium",
  iconSize = 24,
  textType = TextType.M,
  style,
  disabled = false,
  loading = false,
  selected = false,
  accessibilityLabel,
  showShadow = true,
  textColor,
  iconColor,
  bold = false,
  oneLineMode = false,
  animatePress = false,
  animateIcon = false,
  featureId,
  hapticFeedback,
  pressedBackgroundColor,
  pressCooldownMs,
}: Props) => {
  const { theme } = useTheme();
  const unavailable = disabled || loading;
  const palette = getButtonPalette(theme, variant, selected);
  const sizeTokens = getButtonSize(size);
  const [pressed, setPressed] = useState(false);
  const resolvedIconColor = iconColor ?? palette.foregroundColor;
  const icon = !iconName ? null : !animateIcon ? (
    <Ionicons name={iconName} size={iconSize} color={resolvedIconColor} />
  ) : featureId ? (
    <AnimatedFeatureIcon
      featureId={featureId}
      name={iconName}
      size={iconSize}
      color={resolvedIconColor}
      pressed={pressed}
    />
  ) : (
    <AnimatedButtonIcon pressed={pressed}>
      <Ionicons name={iconName} size={iconSize} color={resolvedIconColor} />
    </AnimatedButtonIcon>
  );

  return (
    <PressedButton
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? text}
      disabled={unavailable}
      accessibilityState={{ disabled: unavailable, selected, busy: loading }}
      animatePress={animatePress}
      hapticFeedback={hapticFeedback}
      showShadow={showShadow}
      pressedBackgroundColor={
        pressedBackgroundColor ?? palette.pressedBackgroundColor
      }
      pressCooldownMs={pressCooldownMs}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      activeOpacity={0.8}
      style={[
        {
          minHeight: sizeTokens.minHeight,
          justifyContent: "center",
          alignItems: "center",
          borderWidth: palette.hasBorder ? 1 : 0,
          borderColor: palette.borderColor,
          borderRadius: sizeTokens.radius,
          paddingHorizontal: sizeTokens.horizontalPadding,
          paddingVertical: 10,
          gap: 4,
          backgroundColor: palette.backgroundColor,
          opacity: unavailable ? 0.5 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.foregroundColor} />
      ) : (
        <>
          {icon}
          <ThemedText
            type={textType}
            bold={bold}
            oneLineMode={oneLineMode}
            style={{
              textAlign: "center",
              color: textColor ?? palette.foregroundColor,
            }}
          >
            {text}
          </ThemedText>
        </>
      )}
    </PressedButton>
  );
};

function AnimatedButtonIcon({
  children,
  pressed,
}: PropsWithChildren<{ pressed: boolean }>) {
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  useEffect(() => {
    scale.value = !motionSettings.featureIconAnimations
      ? 1
      : pressed
        ? withTiming(motion.scale.iconPressed, {
            duration: motion.duration.press,
          })
        : withSpring(1, motion.spring.responsive);
  }, [pressed, motionSettings.featureIconAnimations, scale]);
  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
}

export default CommonButton;
