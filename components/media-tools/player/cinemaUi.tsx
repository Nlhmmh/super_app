import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { cinemaColors as C } from "@/theme/cinemaTokens";
import type { HapticFeedbackType } from "@/utils/haptics";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  ScrollView,
  Switch,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
} from "react-native-reanimated";
import { useDownloadsMotion } from "../downloads/shared";

export type CinemaIconName = keyof typeof MaterialCommunityIcons.glyphMap;

/** Wall-clock time that ticks only while `active` (keeps render pure). */
export function useNow(intervalMs: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [active, intervalMs]);
  return now;
}

/** Icon-only control for dark video surfaces (44 pt minimum target). */
export function CinemaIconButton({
  icon,
  label,
  onPress,
  size = 24,
  target = 44,
  selected,
  disabled,
  filled = false,
  expanded,
  hapticFeedback = "selection",
  color = C.text,
  style,
}: {
  icon: CinemaIconName;
  label: string;
  onPress: () => void;
  size?: number;
  target?: number;
  /** Toggle state; announced to assistive technology and tinted accent. */
  selected?: boolean;
  disabled?: boolean;
  /** Translucent dark fill, for controls floating over video. */
  filled?: boolean;
  expanded?: boolean;
  hapticFeedback?: HapticFeedbackType;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <TouchableOpacity
      accessibilityRole={selected === undefined ? "button" : "togglebutton"}
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled, expanded }}
      onPress={onPress}
      disabled={disabled}
      animatePress
      hapticFeedback={hapticFeedback}
      showShadow={false}
      pressedBackgroundColor={C.pressed}
      style={[
        {
          width: target,
          height: target,
          borderRadius: target / 2,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: filled ? C.controlFill : "transparent",
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      <MaterialCommunityIcons
        name={icon}
        size={size}
        color={selected ? C.accent : color}
      />
    </TouchableOpacity>
  );
}

/** Labelled pill action for dark surfaces. */
export function CinemaButton({
  label,
  icon,
  onPress,
  variant = "secondary",
  accessibilityLabel,
  style,
}: {
  label: string;
  icon?: CinemaIconName;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost";
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const background =
    variant === "primary"
      ? C.accent
      : variant === "secondary"
        ? C.elevated
        : "transparent";
  const foreground = variant === "primary" ? C.onAccent : C.text;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      animatePress
      hapticFeedback="light"
      showShadow={false}
      pressedBackgroundColor={variant === "primary" ? "#D4BC66" : C.pressed}
      style={[
        {
          minHeight: 44,
          paddingHorizontal: 16,
          borderRadius: 22,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          backgroundColor: background,
          borderWidth: variant === "ghost" ? 1 : 0,
          borderColor: C.divider,
        },
        style,
      ]}
    >
      {icon ? (
        <MaterialCommunityIcons name={icon} size={20} color={foreground} />
      ) : null}
      <ThemedText
        type={TextType.SM}
        bold
        style={{ color: foreground, flexShrink: 1 }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

/** Single-choice chip (radio semantics). */
export function CinemaChip({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      animatePress
      hapticFeedback="selection"
      showShadow={false}
      pressedBackgroundColor={selected ? "#D4BC66" : C.pressed}
      style={{
        minHeight: 44,
        minWidth: 52,
        paddingHorizontal: 14,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: selected ? C.accent : C.background,
        borderWidth: 1,
        borderColor: selected ? C.accent : C.divider,
      }}
    >
      <ThemedText
        type={TextType.SM}
        bold={selected}
        style={{
          color: selected ? C.onAccent : C.text,
          fontVariant: ["tabular-nums"],
        }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

export function CinemaSection({
  title,
  detail,
  children,
}: {
  title: string;
  /** Optional current-state note shown beside the title. */
  detail?: string | null;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <ThemedText
          type={TextType.XSM}
          accessibilityRole="header"
          style={{
            color: C.textSecondary,
            textTransform: "uppercase",
            letterSpacing: 0.6,
            flexShrink: 1,
          }}
        >
          {title}
        </ThemedText>
        {detail ? (
          <ThemedText type={TextType.XSM} style={{ color: C.accent }}>
            {detail}
          </ThemedText>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {children}
      </View>
    </View>
  );
}

export function CinemaSwitchRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange(!value)}
      style={{
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <ThemedText type={TextType.M} style={{ color: C.text }}>
          {label}
        </ThemedText>
        {description ? (
          <ThemedText type={TextType.XSM} style={{ color: C.textSecondary }}>
            {description}
          </ThemedText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        trackColor={{ false: C.divider, true: C.accent }}
        thumbColor={value ? C.text : C.textSecondary}
      />
    </Pressable>
  );
}

/** Row in the More actions sheet. */
export function CinemaActionRow({
  icon,
  label,
  onPress,
  destructive = false,
}: {
  icon: CinemaIconName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  const color = destructive ? C.danger : C.text;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      animatePress
      hapticFeedback="selection"
      showShadow={false}
      pressedBackgroundColor={C.pressed}
      style={{
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        paddingHorizontal: 8,
        borderRadius: 14,
        backgroundColor: "transparent",
      }}
    >
      <MaterialCommunityIcons name={icon} size={22} color={color} />
      <ThemedText type={TextType.M} style={{ color, flex: 1 }}>
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

/**
 * In-screen bottom sheet (not a native Modal), so it never stacks on
 * another modal and keeps immersive full screen intact. The owner handles
 * Android Back by closing it.
 */
export function CinemaSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { enabled, duration } = useDownloadsMotion();
  if (!open) return null;
  return (
    <View
      style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
    >
      <Animated.View
        entering={enabled ? FadeIn.duration(duration) : undefined}
        exiting={enabled ? FadeOut.duration(duration) : undefined}
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          backgroundColor: C.scrim,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("general.close")}
          onPress={onClose}
          style={{ flex: 1 }}
        />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        entering={enabled ? SlideInDown.duration(duration) : undefined}
        exiting={enabled ? SlideOutDown.duration(duration) : undefined}
        style={{
          position: "absolute",
          bottom: 0,
          alignSelf: "center",
          width: "100%",
          maxWidth: 560,
          maxHeight: "86%",
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          backgroundColor: C.elevated,
          paddingBottom: 8,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingLeft: 20,
            paddingRight: 8,
            paddingTop: 8,
          }}
        >
          <ThemedText
            type={TextType.L}
            accessibilityRole="header"
            style={{ flex: 1, color: C.text }}
          >
            {title}
          </ThemedText>
          <CinemaIconButton
            icon="close"
            label={t("general.close")}
            onPress={onClose}
          />
        </View>
        <ScrollView
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 20 }}
        >
          {children}
        </ScrollView>
      </Animated.View>
    </View>
  );
}
