import { memo, useEffect } from "react";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { useAudioPlayer } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";

const REVOLUTION_MS = 8000;

/**
 * Decorative vector vinyl. Spins only while local music is actually playing,
 * Home is visible and decorative motion is allowed; on pause it eases to a
 * stop instead of freezing. Subscribes to playback itself so the dashboard
 * does not rerender on player updates.
 */
function HeroVinyl({
  size,
  visible,
  motionAllowed,
}: {
  size: number;
  visible: boolean;
  motionAllowed: boolean;
}) {
  const { theme } = useTheme();
  const { currentTrack, isPlaying } = useAudioPlayer();
  const musicPlaying =
    isPlaying && currentTrack !== null && !currentTrack.station;
  const spinning = musicPlaying && visible && motionAllowed;
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (spinning) {
      const start = rotation.value % 360;
      rotation.value = start;
      rotation.value = withRepeat(
        withTiming(start + 360, {
          duration: REVOLUTION_MS,
          easing: Easing.linear,
        }),
        -1,
        false,
      );
      return;
    }
    cancelAnimation(rotation);
    if (visible && motionAllowed) {
      // Smooth deceleration (about a tenth of a turn) instead of a hard stop.
      rotation.value = withTiming(rotation.value + 36, {
        duration: 900,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [motionAllowed, rotation, spinning, visible]);

  useEffect(() => () => cancelAnimation(rotation), [rotation]);

  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));
  const r = size / 2;

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width: size, height: size }, style]}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={r} cy={r} r={r} fill="#111010" />
        {[0.9, 0.78, 0.66, 0.54].map((scale) => (
          <Circle
            key={scale}
            cx={r}
            cy={r}
            r={r * scale}
            fill="none"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth={1}
          />
        ))}
        <Circle cx={r} cy={r} r={r * 0.34} fill={theme.miniPlayerAccent} />
        <Circle
          cx={r * 1.12}
          cy={r * 0.82}
          r={r * 0.07}
          fill={theme.miniPlayerOnAccent}
          opacity={0.35}
        />
        <Circle cx={r} cy={r} r={r * 0.06} fill="#111010" />
        {/* Sheen arc so rotation is perceptible. */}
        <Circle
          cx={r}
          cy={r}
          r={r * 0.72}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth={r * 0.1}
          strokeDasharray={`${r * 0.5} ${r * 4}`}
        />
      </Svg>
    </Animated.View>
  );
}

export default memo(HeroVinyl);
