import { useTheme } from "@/theme/ThemeContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import {
  triggerHapticFeedback,
  type HapticFeedbackType,
} from "@/utils/haptics";
import { useRef, useState } from "react";
import {
  TouchableOpacity,
  type TouchableOpacityProps,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import { BUTTON_SHADOW } from "@/theme/buttonTokens";

export type PressedButtonProps = TouchableOpacityProps & {
  animatePress?: boolean;
  hapticFeedback?: HapticFeedbackType;
  showShadow?: boolean;
  pressedBackgroundColor?: string;
  pressCooldownMs?: number;
};

const AnimatedTouchableOpacity =
  Animated.createAnimatedComponent(TouchableOpacity);

export default function PressedButton({
  animatePress = false,
  hapticFeedback,
  pressCooldownMs,
  ...props
}: PressedButtonProps) {
  if (!animatePress && !hapticFeedback && !pressCooldownMs) {
    return <BasePressedButton {...props} />;
  }
  return (
    <EnhancedPressedButton
      {...props}
      animatePress={animatePress}
      hapticFeedback={hapticFeedback}
      pressCooldownMs={pressCooldownMs}
    />
  );
}

function usePressedShadow(disabled: boolean, enabled: boolean) {
  const { theme } = useTheme();
  const [pressed, setPressed] = useState(false);
  const isPressed = pressed && !disabled;
  if (!enabled) return { setPressed, shadow: undefined, isPressed };
  const shadow: ViewStyle = {
    elevation: disabled
      ? 0
      : isPressed
        ? BUTTON_SHADOW.pressedElevation
        : BUTTON_SHADOW.elevation,
    shadowColor: theme.shadow,
    shadowOffset: {
      width: 0,
      height: isPressed ? BUTTON_SHADOW.pressedOffsetY : BUTTON_SHADOW.offsetY,
    },
    shadowOpacity: disabled
      ? 0
      : isPressed
        ? BUTTON_SHADOW.pressedOpacity
        : BUTTON_SHADOW.opacity,
    shadowRadius: isPressed
      ? BUTTON_SHADOW.pressedRadius
      : BUTTON_SHADOW.radius,
  };
  return { setPressed, shadow, isPressed };
}

function BasePressedButton({
  children,
  disabled = false,
  showShadow = true,
  pressedBackgroundColor,
  onPressIn,
  onPressOut,
  style,
  ...props
}: PressedButtonProps) {
  const { setPressed, shadow, isPressed } = usePressedShadow(
    disabled,
    showShadow,
  );
  return (
    <TouchableOpacity
      {...props}
      disabled={disabled}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={[
        style,
        isPressed && pressedBackgroundColor
          ? { backgroundColor: pressedBackgroundColor }
          : undefined,
        shadow,
      ]}
    >
      {children}
    </TouchableOpacity>
  );
}

function EnhancedPressedButton({
  children,
  disabled = false,
  showShadow = true,
  pressedBackgroundColor,
  onPress,
  onPressIn,
  onPressOut,
  style,
  animatePress,
  hapticFeedback,
  pressCooldownMs,
  ...props
}: PressedButtonProps) {
  const { setPressed, shadow, isPressed } = usePressedShadow(
    disabled,
    showShadow,
  );
  const { hapticsEnabled, hapticsReady, reducedMotion, motionPreferences } =
    useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);
  const pressOpacity = useSharedValue(1);
  const lastAcceptedPressAt = useRef(0);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
    opacity: pressOpacity.value,
  }));

  return (
    <AnimatedTouchableOpacity
      {...props}
      disabled={disabled}
      onPress={(event) => {
        const now = Date.now();
        if (
          pressCooldownMs &&
          lastAcceptedPressAt.current > 0 &&
          now - lastAcceptedPressAt.current < pressCooldownMs
        ) {
          return;
        }
        lastAcceptedPressAt.current = now;
        if (!disabled && hapticFeedback && onPress) {
          triggerHapticFeedback(hapticFeedback, hapticsReady && hapticsEnabled);
        }
        onPress?.(event);
      }}
      onPressIn={(event) => {
        setPressed(true);
        if (animatePress && motionSettings.pressAnimations && !disabled) {
          const performanceMode = motionPreferences.mode === "performance";
          scale.value = withTiming(
            performanceMode ? 0.99 : motion.scale.pressed,
            {
              duration: performanceMode
                ? motionSettings.transitionDuration
                : motion.duration.press,
            },
          );
          translateY.value = withTiming(
            performanceMode ? 0 : motion.translation.pressedY,
            {
              duration: performanceMode
                ? motionSettings.transitionDuration
                : motion.duration.press,
            },
          );
          pressOpacity.value = withTiming(performanceMode ? 0.96 : 0.9, {
            duration: motionSettings.transitionDuration,
          });
        }
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        scale.value = !motionSettings.pressAnimations
          ? 1
          : withSpring(1, motion.spring.responsive);
        translateY.value = !motionSettings.pressAnimations
          ? 0
          : withSpring(0, motion.spring.responsive);
        pressOpacity.value = !motionSettings.pressAnimations
          ? 1
          : withSpring(1, motion.spring.responsive);
        onPressOut?.(event);
      }}
      style={[
        style,
        isPressed && pressedBackgroundColor
          ? { backgroundColor: pressedBackgroundColor }
          : undefined,
        animatedStyle,
        shadow,
      ]}
    >
      {children}
    </AnimatedTouchableOpacity>
  );
}
