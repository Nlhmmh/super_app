import PressedButton from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import type { TouchableOpacityProps } from "react-native";
import { useState, useEffect, type PropsWithChildren } from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { ActivityIndicator } from "react-native";
import type { HapticFeedbackType } from "@/utils/haptics";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import { getButtonPalette, type IconButtonVariant } from "@/theme/buttonTokens";

const IconButton = ({
  isOn,
  onIcon,
  offIcon,
  size = 24,
  color,
  style,
  loading,
  onPress,
  onPressIn,
  onPressOut,
  touchTargetSize = size,
  animatePress = false,
  hapticFeedback,
  pressedBackgroundColor,
  showShadow = false,
  animateIcon = false,
  variant = "subtle",
  selected,
  accessibilityLabel,
  expanded,
  disabled = false,
  ...otherProps
}: TouchableOpacityProps & {
  isOn?: boolean;
  onIcon: keyof typeof Ionicons.glyphMap;
  offIcon: keyof typeof Ionicons.glyphMap;
  size?: number;
  color?: string;
  loading?: boolean;
  onPress: () => void;
  touchTargetSize?: number;
  animatePress?: boolean;
  hapticFeedback?: HapticFeedbackType;
  pressedBackgroundColor?: string;
  showShadow?: boolean;
  animateIcon?: boolean;
  variant?: IconButtonVariant;
  selected?: boolean;
  /** Exposes the expanded state of a control that opens a popover. */
  expanded?: boolean;
}) => {
  const { theme } = useTheme();
  const iconIsOn = isOn ?? selected ?? false;
  const isSelected = selected ?? iconIsOn;
  const palette = getButtonPalette(theme, variant);
  const [iconPressed, setIconPressed] = useState(false);
  const resolvedTouchTarget = Math.max(44, touchTargetSize);
  const iconLabel =
    accessibilityLabel ??
    `${iconIsOn ? onIcon : offIcon}`.replaceAll("-", " ");
  const icon = (
    <Ionicons
      name={iconIsOn ? onIcon : offIcon}
      size={size}
      color={color ?? palette.foregroundColor}
    />
  );
  return (
    <PressedButton
      {...otherProps}
      onPress={() => onPress()}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={iconLabel}
      accessibilityState={{
        disabled: disabled || loading,
        selected: isSelected,
        busy: loading,
        expanded,
      }}
      onPressIn={(event) => {
        setIconPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setIconPressed(false);
        onPressOut?.(event);
      }}
      animatePress={animatePress}
      hapticFeedback={hapticFeedback}
      pressedBackgroundColor={
        pressedBackgroundColor ?? palette.pressedBackgroundColor
      }
      showShadow={showShadow}
      style={[
        {
          minWidth: resolvedTouchTarget,
          minHeight: resolvedTouchTarget,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: resolvedTouchTarget / 2,
          borderWidth: palette.hasBorder ? 1 : 0,
          borderColor: palette.borderColor,
          backgroundColor: palette.backgroundColor,
          opacity: disabled || loading ? 0.5 : 1,
        },
        style,
        { minWidth: resolvedTouchTarget, minHeight: resolvedTouchTarget },
      ]}
      activeOpacity={0.9}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={color ?? palette.foregroundColor}
        />
      ) : animateIcon ? (
        <AnimatedIcon enabled={animateIcon} pressed={iconPressed}>
          {icon}
        </AnimatedIcon>
      ) : (
        icon
      )}
    </PressedButton>
  );
};

function AnimatedIcon({
  children,
  enabled,
  pressed,
}: PropsWithChildren<{ enabled: boolean; pressed: boolean }>) {
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  useEffect(() => {
    if (!enabled || !motionSettings.pressAnimations) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    const performanceMode = motionPreferences.mode === "performance";
    scale.value = pressed
      ? withTiming(performanceMode ? 0.98 : 0.9, {
          duration: motionSettings.transitionDuration,
        })
      : withSpring(1, motion.spring.responsive);
    opacity.value = pressed
      ? withTiming(performanceMode ? 0.96 : 0.78, {
          duration: motionSettings.transitionDuration,
        })
      : withSpring(1, motion.spring.responsive);
  }, [
    enabled,
    motionSettings.pressAnimations,
    motionSettings.transitionDuration,
    motionPreferences.mode,
    opacity,
    pressed,
    scale,
  ]);

  return <Animated.View style={style}>{children}</Animated.View>;
}

export default IconButton;
