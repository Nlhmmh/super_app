import { TextType, ThemedText } from "@/components/ThemedText";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { resolveMusicMotionPreferences } from "@/theme/motion";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

// Bar grows from the baseline with a short stagger. Height reflects the real
// listened time; scaleY is only the reveal.
export default function MusicChartColumn({
  index,
  listenedSeconds,
  ratio,
  label,
  barWidth = "70%",
}: {
  index: number;
  listenedSeconds: number;
  ratio: number;
  label: string | null;
  barWidth?: string;
}) {
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { enabled, entranceAnimations } = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const reveal = useSharedValue(enabled ? 0 : 1);
  useEffect(() => {
    if (!enabled) {
      reveal.value = 1;
      return;
    }
    reveal.value = 0;
    reveal.value = withDelay(
      entranceAnimations ? Math.min(index * 10, 120) : 0,
      withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) }),
    );
  }, [enabled, entranceAnimations, index, listenedSeconds, reveal]);
  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: reveal.value }],
  }));
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "flex-end",
        height: "100%",
        gap: 4,
      }}
    >
      <Animated.View
        style={[
          {
            width: barWidth as `${number}%`,
            minHeight: listenedSeconds > 0 ? 5 : 2,
            height: `${Math.max(2, ratio * 100)}%`,
            borderRadius: 6,
            backgroundColor: theme.primary,
            transformOrigin: "bottom",
          },
          barStyle,
        ]}
      />
      {label ? <ThemedText type={TextType.XSM}>{label}</ThemedText> : null}
    </View>
  );
}

