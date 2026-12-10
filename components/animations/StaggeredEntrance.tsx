import { useEffect, useRef, type PropsWithChildren } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";

export default function StaggeredEntrance({
  children,
  active,
  focused,
  delay = 0,
  style,
}: PropsWithChildren<{
  active: boolean;
  focused: boolean;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}>) {
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  if (!active || !motionSettings.entranceAnimations) {
    return <View style={style}>{children}</View>;
  }
  return (
    <AnimatedEntrance delay={delay} focused={focused} style={style}>
      {children}
    </AnimatedEntrance>
  );
}

function AnimatedEntrance({
  children,
  delay,
  focused,
  style,
}: PropsWithChildren<{
  delay: number;
  focused: boolean;
  style?: StyleProp<ViewStyle>;
}>) {
  const opacity = useSharedValue<number>(0);
  const translateY = useSharedValue<number>(motion.translation.entranceY);
  const scale = useSharedValue<number>(motion.scale.entrance);
  const hasStarted = useRef(false);

  useEffect(() => {
    if (!focused) {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
      cancelAnimation(scale);
      opacity.value = 1;
      translateY.value = 0;
      scale.value = 1;
      return;
    }
    if (hasStarted.current) return;
    hasStarted.current = true;
    const config = {
      duration: motion.duration.entrance,
      easing: Easing.out(Easing.cubic),
    };
    opacity.value = withDelay(delay, withTiming(1, config));
    translateY.value = withDelay(delay, withTiming(0, config));
    scale.value = withDelay(delay, withTiming(1, config));

    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
      cancelAnimation(scale);
    };
  }, [delay, focused, opacity, scale, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
  );
}
