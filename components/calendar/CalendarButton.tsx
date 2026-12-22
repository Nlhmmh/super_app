import PressedButton from "@/components/PressedButton";
import { getButtonSize, type ButtonSize } from "@/theme/buttonTokens";
import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { ActivityIndicator, type StyleProp, StyleSheet, Text, type ViewStyle } from "react-native";
import { type IoniconName, useCalendarDisplay } from "./CalendarDisplayContext";

/**
 * Text action in calendar colours (burgundy primary, parchment secondary,
 * burgundy/gold tertiary). Same sizes, press animation and haptics as the
 * shared CustomButton; only the colours differ, so the global theme is
 * untouched.
 */
function CalendarButton({
  title,
  onPress,
  variant = "primary",
  size = "medium",
  iconName,
  loading = false,
  disabled = false,
  accessibilityLabel,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "tertiary";
  size?: ButtonSize;
  iconName?: IoniconName;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useCalendarDisplay();
  const colors = palette.buttons[variant];
  const tokens = getButtonSize(size);
  const unavailable = disabled || loading;
  return (
    <PressedButton
      animatePress
      hapticFeedback="light"
      showShadow={false}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: unavailable, busy: loading }}
      disabled={unavailable}
      onPress={onPress}
      pressedBackgroundColor={colors.pressed}
      style={[
        styles.button,
        {
          minHeight: Math.max(44, tokens.minHeight),
          borderRadius: tokens.radius,
          paddingHorizontal: tokens.horizontalPadding,
          backgroundColor: colors.background,
          borderColor: colors.border,
          opacity: unavailable ? 0.5 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.foreground} />
      ) : (
        <>
          {iconName && <Ionicons name={iconName} size={17} color={colors.foreground} accessible={false} />}
          <Text numberOfLines={2} style={[styles.text, { color: colors.foreground }]}>
            {title}
          </Text>
        </>
      )}
    </PressedButton>
  );
}

export default memo(CalendarButton);

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
});
