import { Ionicons } from "@expo/vector-icons";
import type { FeatureDefinition } from "@/features/featureRegistry";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import {
  getFeatureIconAnimationPreset,
  resolveMotionPreferences,
} from "@/theme/motion";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useEffect } from "react";

export default function AnimatedFeatureIcon({
  featureId,
  name,
  size,
  color,
  pressed,
}: {
  featureId: string;
  name: FeatureDefinition["icon"];
  size: number;
  color: string;
  pressed: boolean;
}) {
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const preset = getFeatureIconAnimationPreset(featureId);
  const progress = useSharedValue(1);
  const emphasis = motionSettings.expressiveIcons ? 1.25 : 1;

  useEffect(() => {
    if (!motionSettings.featureIconAnimations || !preset) {
      cancelAnimation(progress);
      progress.value = 1;
      return;
    }
    if (!pressed) return;
    progress.value = 0;
    progress.value = withTiming(1, { duration: preset.duration });
  }, [motionSettings.featureIconAnimations, pressed, preset, progress]);

  const animatedStyle = useAnimatedStyle(() => {
    const value = progress.value;
    const pulse = Math.sin(Math.PI * value);
    const translateX =
      preset?.animation === "slide"
        ? Math.sin(Math.PI * 2 * value) * 4 * emphasis
        : 0;
    const translateY =
      preset?.animation === "bounce" ? -5 * pulse * emphasis : 0;
    const scale =
      preset?.animation === "signal"
        ? 1 + Math.sin(Math.PI * 3 * value) * 0.1 * emphasis
        : preset?.animation === "heartbeat"
          ? 1 + Math.max(0, Math.sin(Math.PI * 4 * value)) * 0.12 * emphasis
          : 1;
    const rotation =
      preset?.animation === "compass"
        ? 360 * value
        : preset?.animation === "page-flip"
          ? -12 * pulse * emphasis
          : preset?.animation === "gear"
            ? 90 * pulse
            : preset?.animation === "sun-cloud"
              ? 10 * pulse * emphasis
              : preset?.animation === "clock"
                ? 90 * pulse
                : preset?.animation === "bounce"
                  ? -8 * pulse * emphasis
                  : 0;

    return {
      transform: [
        { translateX },
        { translateY },
        { scale },
        { rotate: `${rotation}deg` },
      ],
    };
  }, [emphasis, preset]);

  return (
    <Animated.View style={animatedStyle}>
      <Ionicons name={name} size={size} color={color} />
    </Animated.View>
  );
}
