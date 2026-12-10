import { Ionicons } from "@expo/vector-icons";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import { useEffect, useRef } from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

export default function AnimatedFavouriteIcon({
  favourite,
  size,
  color,
}: {
  favourite: boolean;
  size: number;
  color: string;
}) {
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const previousFavourite = useRef(favourite);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (previousFavourite.current === favourite) return;
    previousFavourite.current = favourite;
    if (!motionSettings.featureIconAnimations) {
      scale.value = 1;
      return;
    }
    scale.value = withSequence(
      withTiming(favourite ? 1.2 : 0.82, {
        duration: motion.duration.press * 1.4,
      }),
      withSpring(1, motion.spring.responsive),
    );
  }, [favourite, motionSettings.featureIconAnimations, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Ionicons
        name={favourite ? "heart" : "heart-outline"}
        size={size}
        color={color}
      />
    </Animated.View>
  );
}
