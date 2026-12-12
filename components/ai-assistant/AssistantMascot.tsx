import { useTheme } from "@/theme/ThemeContext";
import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

export default function AssistantMascot({ animate }: { animate: boolean }) {
  const { theme } = useTheme();
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === "active");
  const lift = useSharedValue(0);
  const eyes = useSharedValue(1);

  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!animate || !active || !focused) return;
    lift.value = withRepeat(
      withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    eyes.value = withRepeat(
      withSequence(
        withDelay(3400, withTiming(0.1, { duration: 85 })),
        withTiming(1, { duration: 110 }),
      ),
      -1,
    );
    return () => {
      cancelAnimation(lift);
      cancelAnimation(eyes);
      lift.value = 0;
      eyes.value = 1;
    };
  }, [active, animate, focused, lift, eyes]);

  const floating = useAnimatedStyle(() => ({
    transform: [{ translateY: -6 * lift.value }],
  }));
  const blinking = useAnimatedStyle(() => ({
    transform: [{ scaleY: eyes.value }],
  }));
  const shimmer = useAnimatedStyle(() => ({
    opacity: 0.55 + 0.45 * lift.value,
  }));

  return (
    <View
      style={{ width: 244, height: 154, alignSelf: "center" }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={244} height={154}>
        <Circle cx={122} cy={75} r={66} fill={theme.primary} opacity={0.08} />
        <Ellipse
          cx={122}
          cy={76}
          rx={110}
          ry={40}
          rotation={-16}
          origin="122,76"
          stroke={theme.primary}
          strokeOpacity={0.35}
          strokeDasharray="3 6"
          fill="none"
        />
        <Ellipse
          cx={122}
          cy={145}
          rx={36}
          ry={4}
          fill={theme.primary}
          opacity={0.16}
        />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, shimmer]}>
        <Svg width={244} height={154} fill={theme.primary}>
          <Path d="M38 32 Q39 45 50 46 Q39 47 38 60 Q37 47 26 46 Q37 45 38 32 M201 14 Q202 24 211 25 Q202 26 201 36 Q200 26 191 25 Q200 24 201 14 M208 100 Q209 113 221 114 Q209 115 208 128 Q207 115 195 114 Q207 113 208 100" />
          <Circle cx={54} cy={116} r={4} fill="#F58B45" />
          <Circle cx={224} cy={64} r={3} />
          <Circle cx={68} cy={25} r={3} />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, floating]}>
        <Svg width={244} height={154}>
          <Defs>
            <LinearGradient id="shell" x1="0%" y1="0%" x2="20%" y2="100%">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset=".65" stopColor="#FFF7DF" />
              <Stop offset="1" stopColor="#F9BC80" />
            </LinearGradient>
          </Defs>
          <Path
            d="M122 37V21 M181 57l5 -8 M188 63l8 -5"
            stroke="#CB702E"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <Circle cx={122} cy={20} r={7} fill="#FF873E" />
          <Circle cx={120} cy={18} r={2} fill="white" />
          <Rect x={64} y={54} width={116} height={29} rx={12} fill="#EE823B" />
          <Ellipse
            cx={122}
            cy={108}
            rx={32}
            ry={28}
            fill="url(#shell)"
            stroke="#E69A57"
          />
          <Ellipse
            cx={83}
            cy={110}
            rx={9}
            ry={16}
            rotation={31}
            origin="83,110"
            fill="url(#shell)"
            stroke="#E69A57"
          />
          <Ellipse
            cx={175}
            cy={93}
            rx={10}
            ry={17}
            rotation={39}
            origin="175,93"
            fill="url(#shell)"
            stroke="#E69A57"
          />
          <Rect
            x={71}
            y={31}
            width={102}
            height={68}
            rx={31}
            fill="url(#shell)"
            stroke="#E69A57"
          />
          <Rect x={81} y={43} width={82} height={46} rx={22} fill="#29303E" />
          <Path
            d="M116 73 Q122 80 128 73"
            stroke="#FFF1CD"
            fill="none"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <Ellipse cx={95} cy={73} rx={5} ry={2.5} fill="#FF998B" />
          <Ellipse cx={149} cy={73} rx={5} ry={2.5} fill="#FF998B" />
          <Path
            d="M122 105 Q123 113 132 114 Q123 115 122 124 Q121 115 112 114 Q121 113 122 105"
            fill="#EF7838"
          />
        </Svg>
        <Animated.View style={[styles.eyes, blinking]}>
          <View style={styles.eye} />
          <View style={styles.eye} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  eyes: {
    position: "absolute",
    top: 56,
    left: 101,
    width: 42,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  eye: { width: 8, height: 13, borderRadius: 5, backgroundColor: "#98F5DF" },
});
