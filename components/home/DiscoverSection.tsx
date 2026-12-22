import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useAudioPlayer } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import { motion } from "@/theme/motion";
import {
  gregorianToMyanmar,
  toBurmeseNumerals,
  toDateKey,
} from "@/utils/myanmarCalendar";
import { HOME_RADIUS } from "./homeShared";

type CardProps = {
  title: string;
  subtitle: string;
  subtitleKey?: string;
  icon: ReactNode;
  background: string;
  foreground: string;
  stacked: boolean;
  onPress: () => void;
  onPressIn?: () => void;
};

function DiscoverFeatureCard({
  title,
  subtitle,
  subtitleKey,
  icon,
  background,
  foreground,
  stacked,
  onPress,
  onPressIn,
}: CardProps) {
  return (
    <TouchableOpacity
      animatePress
      hapticFeedback="light"
      pressCooldownMs={400}
      showShadow={false}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
      onPressIn={onPressIn}
      style={[
        stacked ? styles.cardStacked : styles.card,
        { backgroundColor: background },
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: foreground }]}>
        {icon}
      </View>
      <View style={stacked ? styles.copyStacked : styles.copy}>
        <ThemedText
          type={TextType.SM}
          bold
          numberOfLines={2}
          style={{ color: foreground }}
        >
          {title}
        </ThemedText>
        <Animated.View key={subtitleKey} entering={subtitleKey ? FadeIn : undefined}>
          <ThemedText
            type={TextType.XSM}
            numberOfLines={stacked ? 2 : 3}
            style={{ color: foreground, opacity: 0.85 }}
          >
            {subtitle}
          </ThemedText>
        </Animated.View>
      </View>
    </TouchableOpacity>
  );
}

/** Two signal arcs that pulse only while radio is actually playing. */
function RadioSignalIcon({
  color,
  active,
}: {
  color: string;
  active: boolean;
}) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (active) {
      pulse.value = withRepeat(
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: motion.duration.fast });
    }
    return () => cancelAnimation(pulse);
  }, [active, pulse]);
  const waveStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.65,
    transform: [{ scale: 0.9 + pulse.value * 0.15 }],
  }));
  return (
    <View style={styles.signal}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, waveStyle]}>
        <Ionicons name="wifi" size={30} color={color} style={styles.waves} />
      </Animated.View>
      <Ionicons name="radio" size={20} color={color} />
    </View>
  );
}

type SectionProps = {
  visible: boolean;
  motionAllowed: boolean;
  onOpenFeature: (featureId: string) => void;
};

function RadioCard({
  visible,
  motionAllowed,
  stacked,
  onOpenFeature,
}: SectionProps & { stacked: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { currentTrack, isPlaying } = useAudioPlayer();
  const station = currentTrack?.station ?? null;
  const radioPlaying = isPlaying && station !== null;
  return (
    <DiscoverFeatureCard
      title={t("home.radio")}
      subtitle={station?.name || t("home.discover.radioSubtitle")}
      icon={
        <RadioSignalIcon
          color={theme.tertiaryContainer}
          active={radioPlaying && visible && motionAllowed}
        />
      }
      background={theme.tertiaryContainer}
      foreground={theme.onTertiaryContainer}
      stacked={stacked}
      onPress={() => onOpenFeature("radio")}
    />
  );
}

function CalendarCard({
  visible,
  motionAllowed,
  stacked,
  onOpenFeature,
}: SectionProps & { stacked: boolean }) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  // Re-evaluated when Home becomes visible so the date rolls over at midnight.
  const [dayKey, setDayKey] = useState(() => toDateKey(new Date()));
  useEffect(() => {
    if (!visible) return;
    const today = toDateKey(new Date());
    setDayKey((current) => (current === today ? current : today));
  }, [visible]);
  const burmese = i18n.language.startsWith("my");
  const myanmarDate = useMemo(() => {
    try {
      const date = gregorianToMyanmar(new Date(`${dayKey}T12:00:00`));
      return burmese
        ? `${date.monthMy} ${date.moonPhaseMy} ${toBurmeseNumerals(date.fortnightDay)}`
        : `${date.monthEn} ${date.moonPhase} ${date.fortnightDay}`;
    } catch {
      return null;
    }
  }, [burmese, dayKey]);
  return (
    <DiscoverFeatureCard
      title={t("home.myanmar-calendar")}
      subtitle={myanmarDate ?? t("home.discover.calendarSubtitle")}
      subtitleKey={motionAllowed ? dayKey : undefined}
      icon={<Ionicons name="calendar" size={20} color={theme.homeAmberContainer} />}
      background={theme.homeAmberContainer}
      foreground={theme.onHomeAmberContainer}
      stacked={stacked}
      onPress={() => onOpenFeature("calendar")}
    />
  );
}

function AiCard({
  motionAllowed,
  stacked,
  onOpenFeature,
}: SectionProps & { stacked: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const sparkle = useSharedValue(0);
  const sparkleStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: 1 + sparkle.value * 0.22 },
      { rotate: `${sparkle.value * 18}deg` },
    ],
  }));
  return (
    <DiscoverFeatureCard
      title={t("aiAssistant.title")}
      subtitle={t("home.discover.aiSubtitle")}
      icon={
        <Animated.View style={sparkleStyle}>
          <Ionicons name="sparkles" size={20} color={theme.homeLavenderContainer} />
        </Animated.View>
      }
      background={theme.homeLavenderContainer}
      foreground={theme.onHomeLavenderContainer}
      stacked={stacked}
      onPressIn={() => {
        if (!motionAllowed) return;
        sparkle.value = withSequence(
          withTiming(1, { duration: motion.duration.fast }),
          withSpring(0, motion.spring.responsive),
        );
      }}
      // Opens the assistant only; Home never loads or runs a model.
      onPress={() => onOpenFeature("ai-assistant")}
    />
  );
}

/**
 * Secondary features: Radio first, then Myanmar Calendar and Offline AI.
 * Three balanced columns; on narrow screens or large font scales the cards
 * stack as rows so Burmese labels keep their size.
 */
function DiscoverSection(props: SectionProps) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.3;
  return (
    <View style={stacked ? styles.stack : styles.grid}>
      <RadioCard {...props} stacked={stacked} />
      <CalendarCard {...props} stacked={stacked} />
      <AiCard {...props} stacked={stacked} />
    </View>
  );
}

export default memo(DiscoverSection);

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    gap: 10,
  },
  stack: {
    gap: 10,
  },
  card: {
    flex: 1,
    minWidth: 0,
    minHeight: 132,
    gap: 10,
    padding: 12,
    borderRadius: HOME_RADIUS.secondary,
  },
  cardStacked: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: HOME_RADIUS.secondary,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    gap: 2,
  },
  copyStacked: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  signal: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
  waves: {
    marginTop: -14,
  },
});
