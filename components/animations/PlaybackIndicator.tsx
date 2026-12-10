import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useEffect } from "react";
import { View } from "react-native";

export default function PlaybackIndicator({
  playing,
  visible,
  enabled,
  color,
}: {
  playing: boolean;
  visible: boolean;
  enabled: boolean;
  color: string;
}) {
  const firstBar = useSharedValue(0.65);
  const secondBar = useSharedValue(0.65);
  const thirdBar = useSharedValue(0.65);
  const shouldAnimate = playing && visible && enabled;

  useEffect(() => {
    const bars = [firstBar, secondBar, thirdBar];
    if (!shouldAnimate) {
      bars.forEach((bar) => {
        cancelAnimation(bar);
        bar.value = 0.65;
      });
      return;
    }

    bars.forEach((bar, index) => {
      bar.value = withDelay(
        index * 100,
        withRepeat(withTiming(1, { duration: 300 }), -1, true),
      );
    });

    return () => {
      bars.forEach(cancelAnimation);
    };
  }, [firstBar, secondBar, shouldAnimate, thirdBar]);

  const firstStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: firstBar.value }],
  }));
  const secondStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: secondBar.value }],
  }));
  const thirdStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: thirdBar.value }],
  }));

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: 18,
        height: 16,
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
      }}
    >
      {[firstStyle, secondStyle, thirdStyle].map((style, index) => (
        <Animated.View
          key={index}
          style={[
            {
              width: 3,
              height: 15,
              borderRadius: 2,
              backgroundColor: color,
            },
            style,
          ]}
        />
      ))}
    </View>
  );
}
