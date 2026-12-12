import { ThemedText } from "@/components/ThemedText";
import PressedButton from "@/components/PressedButton";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { resolveMotionPreferences } from "@/theme/motion";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

type Props = {
  reasoning: string;
  isOpenByModel: boolean;
  reasoningDurationMs: number | null;
  defaultExpanded?: boolean;
};

export function ReasoningPanel({
  reasoning,
  isOpenByModel,
  reasoningDurationMs,
  defaultExpanded = false,
}: Props) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const animationDuration = motionSettings.entranceAnimations
    ? motionSettings.transitionDuration
    : 0;
  const [expanded, setExpanded] = useState(
    defaultExpanded && reasoningDurationMs === null,
  );
  const [measuredDurationMs, setMeasuredDurationMs] = useState<number | null>(
    reasoningDurationMs,
  );
  const wasOpen = useRef(isOpenByModel);
  const thinkingStartedAt = useRef<number | null>(
    isOpenByModel ? Date.now() : null,
  );
  const chevronRotation = useSharedValue(expanded ? 180 : 0);

  useEffect(() => {
    if (isOpenByModel && !wasOpen.current) {
      thinkingStartedAt.current = Date.now();
      if (defaultExpanded) setExpanded(true);
    } else if (!isOpenByModel && wasOpen.current) {
      const startedAt = thinkingStartedAt.current;
      if (startedAt !== null) {
        setMeasuredDurationMs(Math.max(0, Date.now() - startedAt));
      }
      setExpanded(false);
    }
    wasOpen.current = isOpenByModel;
  }, [defaultExpanded, isOpenByModel]);

  useEffect(() => {
    if (reasoningDurationMs !== null) {
      setMeasuredDurationMs(reasoningDurationMs);
    }
  }, [reasoningDurationMs]);

  useEffect(() => {
    chevronRotation.value = animationDuration
      ? withTiming(expanded ? 180 : 0, { duration: animationDuration })
      : expanded
        ? 180
        : 0;
  }, [animationDuration, chevronRotation, expanded]);

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronRotation.value}deg` }],
  }));
  const layoutTransition = animationDuration
    ? LinearTransition.duration(animationDuration)
    : undefined;
  const contentAnimation = animationDuration
    ? FadeIn.duration(animationDuration)
    : undefined;
  const contentExitAnimation = animationDuration
    ? FadeOut.duration(animationDuration)
    : undefined;

  if (!reasoning && !isOpenByModel) return null;

  const title = isOpenByModel
    ? t("aiAssistant.thinking")
    : measuredDurationMs !== null
      ? t("aiAssistant.thoughtFor", {
          seconds: (measuredDurationMs / 1000).toFixed(1),
        })
      : t("aiAssistant.reasoningComplete");

  return (
    <Animated.View
      layout={layoutTransition}
      style={{
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        backgroundColor: theme.surfaceVariant,
        borderRadius: 16,
        overflow: "hidden",
      }}
    >
      <PressedButton
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={{
          minHeight: 44,
          paddingHorizontal: 14,
          paddingVertical: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        {isOpenByModel ? (
          <ThinkingIndicator
            active
            color={theme.primary}
            animationDuration={animationDuration}
          />
        ) : (
          <Ionicons
            name="sparkles-outline"
            size={17}
            color={theme.onSurfaceVariant}
          />
        )}
        <ThemedText
          style={{
            flex: 1,
            fontSize: 13,
            fontWeight: isOpenByModel ? "600" : "500",
            color: theme.onSurfaceVariant,
          }}
        >
          {title}
        </ThemedText>
        <Animated.View style={chevronStyle}>
          <Ionicons
            name="chevron-down"
            size={17}
            color={theme.onSurfaceVariant}
          />
        </Animated.View>
      </PressedButton>
      {expanded && reasoning ? (
        <Animated.View
          entering={contentAnimation}
          exiting={contentExitAnimation}
          style={{
            marginHorizontal: 12,
            marginBottom: 12,
            paddingHorizontal: 12,
            paddingVertical: 10,
            borderRadius: 12,
            backgroundColor: theme.surface,
          }}
        >
          <ThemedText
            selectable
            style={{
              fontSize: 13,
              lineHeight: 20,
              color: theme.onSurfaceVariant,
            }}
          >
            {reasoning.trim()}
          </ThemedText>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

export function ThinkingIndicator({
  active,
  color,
  animationDuration,
}: {
  active: boolean;
  color: string;
  animationDuration: number;
}) {
  const firstDot = useSharedValue(0);
  const secondDot = useSharedValue(0);
  const thirdDot = useSharedValue(0);
  const shouldAnimate = active && animationDuration > 0;

  useEffect(() => {
    const dots = [firstDot, secondDot, thirdDot];
    if (!shouldAnimate) {
      dots.forEach((dot) => {
        cancelAnimation(dot);
        dot.value = 0.35;
      });
      return;
    }
    dots.forEach((dot, index) => {
      dot.value = withDelay(
        index * 120,
        withRepeat(withTiming(1, { duration: 420 }), -1, true),
      );
    });
    return () => dots.forEach(cancelAnimation);
  }, [firstDot, secondDot, shouldAnimate, thirdDot]);

  const firstStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + firstDot.value * 0.65,
    transform: [{ scale: 0.8 + firstDot.value * 0.2 }],
  }));
  const secondStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + secondDot.value * 0.65,
    transform: [{ scale: 0.8 + secondDot.value * 0.2 }],
  }));
  const thirdStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + thirdDot.value * 0.65,
    transform: [{ scale: 0.8 + thirdDot.value * 0.2 }],
  }));

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: 18,
        height: 18,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      {[firstStyle, secondStyle, thirdStyle].map((style, index) => (
        <Animated.View
          key={index}
          style={[
            {
              width: 4,
              height: 4,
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
