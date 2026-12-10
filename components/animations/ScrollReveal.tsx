import { useHomeScrollOffset } from "@/contexts/HomeScrollContext";
import { motion } from "@/theme/motion";
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  FadeOutDown,
  LinearTransition,
  withTiming,
} from "react-native-reanimated";
import {
  useWindowDimensions,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import type { PropsWithChildren } from "react";

export default function ScrollReveal({
  children,
  enabled,
  duration = 0,
  style,
}: PropsWithChildren<{
  enabled: boolean;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}>) {
  const homeScrollOffset = useHomeScrollOffset();
  const fallbackScrollOffset = useSharedValue(0);
  const scrollOffset = homeScrollOffset ?? fallbackScrollOffset;
  const { height } = useWindowDimensions();
  const top = useSharedValue(0);
  const measured = useSharedValue(false);
  const revealed = useSharedValue(false);
  const opacity = useSharedValue(1);
  const translateY = useSharedValue(0);

  const onLayout = (event: LayoutChangeEvent) => {
    const position = event.nativeEvent.layout.y;
    top.value = position;
    measured.value = true;
    if (!enabled || position < height * 0.85) {
      revealed.value = true;
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    revealed.value = false;
    opacity.value = 0;
    translateY.value = motion.translation.scrollRevealY;
  };

  useAnimatedReaction(
    () => ({
      enabled,
      visible:
        measured.value &&
        scrollOffset.value + height >= top.value - height * 0.08,
    }),
    ({ enabled: isEnabled, visible }) => {
      if (!isEnabled) {
        revealed.value = true;
        opacity.value = 1;
        translateY.value = 0;
        return;
      }
      if (visible && !revealed.value) {
        revealed.value = true;
        opacity.value = withTiming(1, { duration: 230 });
        translateY.value = withTiming(0, { duration: 230 });
      }
    },
    [enabled, height],
  );

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View
      onLayout={onLayout}
      exiting={duration > 0 ? FadeOutDown.duration(duration) : undefined}
      layout={duration > 0 ? LinearTransition.duration(duration) : undefined}
      style={[style, animatedStyle]}
    >
      {children}
    </Animated.View>
  );
}
