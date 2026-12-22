import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import {
  MINIMUM_TRACK_DURATIONS,
  type MinimumTrackDuration,
} from "@/utils/musicFilters";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState, type ComponentRef, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Switch, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import AnchoredPopover from "./AnchoredPopover";

const Divider = () => {
  const { theme } = useTheme();
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: theme.outlineVariant,
        marginHorizontal: 14,
      }}
    />
  );
};

const SectionHeading = ({ children }: { children: string }) => {
  const { theme } = useTheme();
  return (
    <ThemedText
      type={TextType.XSM}
      style={{
        color: theme.textTint,
        textTransform: "uppercase",
        letterSpacing: 0.6,
      }}
    >
      {children}
    </ThemedText>
  );
};

/** Mutually exclusive minimum-duration control with a sliding indicator. */
function DurationSegment({
  value,
  onChange,
}: {
  value: MinimumTrackDuration;
  onChange: (value: MinimumTrackDuration) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { enabled } = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [trackWidth, setTrackWidth] = useState(0);
  const index = Math.max(0, MINIMUM_TRACK_DURATIONS.indexOf(value));
  const position = useSharedValue(index);
  const segmentWidth = Math.max(0, (trackWidth - 6) / 3);

  useEffect(() => {
    position.value = enabled
      ? withSpring(index, motion.spring.responsive)
      : index;
  }, [enabled, index, position]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * segmentWidth }],
  }));

  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      style={{
        flexDirection: "row",
        padding: 3,
        borderRadius: 12,
        backgroundColor: theme.secondaryContainer,
        position: "relative",
      }}
    >
      {trackWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              top: 3,
              left: 3,
              width: segmentWidth,
              height: 38,
              borderRadius: 9,
              backgroundColor: theme.primaryContainer,
            },
            indicatorStyle,
          ]}
        />
      )}
      {MINIMUM_TRACK_DURATIONS.map((option) => {
        const selected = option === value;
        return (
          <TouchableOpacity
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={
              option === 0
                ? t("music.filter-duration-any")
                : t("music.filter-duration-seconds", { seconds: option })
            }
            accessibilityState={{ selected, checked: selected }}
            onPress={() => onChange(option)}
            animatePress
            hapticFeedback="selection"
            showShadow={false}
            pressedBackgroundColor="transparent"
            style={{
              flex: 1,
              minHeight: 38,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 9,
            }}
          >
            <ThemedText
              type={TextType.XSM}
              bold={selected}
              style={{
                color: selected
                  ? theme.onPrimaryContainer
                  : theme.onSecondaryContainer,
              }}
            >
              {option === 0
                ? t("music.filter-duration-any")
                : t("music.filter-duration-seconds", { seconds: option })}
            </ThemedText>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/**
 * Compact filter popover anchored under the toolbar filter icon: minimum
 * duration (single choice), recordings-folder toggle, Reset and the active
 * count. Every change applies to the library immediately; the popover stays
 * open until dismissed.
 */
export default function MusicFilterPopover({
  open,
  onClose,
  anchorRef,
  minimumDurationSeconds,
  onMinimumDurationChange,
  hideRecordings,
  onHideRecordingsChange,
  activeFilterCount,
  onReset,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<ComponentRef<typeof View> | null>;
  minimumDurationSeconds: MinimumTrackDuration;
  onMinimumDurationChange: (value: MinimumTrackDuration) => void;
  hideRecordings: boolean;
  onHideRecordingsChange: (value: boolean) => void;
  activeFilterCount: number;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const hasActiveFilters = activeFilterCount > 0;

  return (
    <AnchoredPopover
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      preferredWidth={300}
      estimatedContentHeight={360}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: 10,
        }}
      >
        <ThemedText type={TextType.M} bold style={{ color: theme.onSurface }}>
          {t("music.filter-title")}
        </ThemedText>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("music.filter-reset")}
          accessibilityState={{ disabled: !hasActiveFilters }}
          disabled={!hasActiveFilters}
          onPress={onReset}
          hapticFeedback="selection"
          animatePress
          showShadow={false}
          pressedBackgroundColor={theme.primaryContainer}
          style={{
            minHeight: 28,
            paddingHorizontal: 8,
            justifyContent: "center",
            borderRadius: 8,
          }}
        >
          <ThemedText
            type={TextType.XSM}
            bold
            style={{
              color: hasActiveFilters ? theme.primary : theme.textTint,
              opacity: hasActiveFilters ? 1 : 0.5,
            }}
          >
            {t("music.filter-reset")}
          </ThemedText>
        </TouchableOpacity>
      </View>
      <Divider />
      <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 10 }}>
        <SectionHeading>{t("music.filter-minimum-duration")}</SectionHeading>
        <DurationSegment
          value={minimumDurationSeconds}
          onChange={onMinimumDurationChange}
        />
      </View>
      <Divider />
      <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 10 }}>
        <SectionHeading>{t("music.filter-file-location")}</SectionHeading>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            minHeight: 44,
          }}
        >
          <Ionicons name="folder-outline" size={20} color={theme.textTint} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <ThemedText
              type={TextType.SM}
              bold
              style={{ color: theme.onSurface }}
            >
              {t("music.filter-hide-recordings")}
            </ThemedText>
            <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
              {t("music.filter-hide-recordings-description")}
            </ThemedText>
          </View>
          <Switch
            value={hideRecordings}
            onValueChange={onHideRecordingsChange}
            accessibilityLabel={t("music.filter-hide-recordings")}
            trackColor={{ false: theme.outlineVariant, true: theme.primary }}
            thumbColor={hideRecordings ? theme.onPrimary : theme.surface}
          />
        </View>
      </View>
      <Divider />
      <ThemedText
        type={TextType.XSM}
        accessibilityLiveRegion="polite"
        style={{
          color: theme.textTint,
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}
      >
        {t("music.filter-active-count", { count: activeFilterCount })}
      </ThemedText>
    </AnchoredPopover>
  );
}
