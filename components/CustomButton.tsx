import { Ionicons } from "@expo/vector-icons";
import PressedButton from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import React from "react";
import {
  ActivityIndicator,
  DimensionValue,
  GestureResponderEvent,
  StyleSheet,
} from "react-native";
import { TextType, ThemedText } from "./ThemedText";
import {
  getButtonPalette,
  getButtonSize,
  type ButtonSize,
  type TextButtonVariant,
} from "@/theme/buttonTokens";

type Props = {
  title: string;
  onPress: (event: GestureResponderEvent) => void;
  variant?: TextButtonVariant;
  size?: ButtonSize;
  large?: boolean;
  textType?: TextType;
  loading?: boolean;
  disabled?: boolean;
  selected?: boolean;
  stretch?: boolean;
  width?: DimensionValue;
  accessibilityLabel?: string;
  iconName?: keyof typeof Ionicons.glyphMap;
} & React.ComponentProps<typeof PressedButton>;

function CustomButton({
  title,
  onPress,
  variant = "primary",
  large = false,
  size,
  textType = TextType.M,
  loading = false,
  disabled = false,
  selected = false,
  stretch = false,
  width,
  accessibilityLabel,
  iconName,
  style: customStyle,
  accessibilityState,
  showShadow,
  ...otherProps
}: Props) {
  const { theme } = useTheme();
  const resolvedSize: ButtonSize = size ?? (large ? "large" : "medium");
  const sizeTokens = getButtonSize(resolvedSize);
  const palette = getButtonPalette(theme, variant, selected);
  const unavailable = disabled || loading;

  const styles = StyleSheet.create({
    container: {
      minHeight: sizeTokens.minHeight,
      borderRadius: sizeTokens.radius,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: sizeTokens.horizontalPadding,
      borderWidth: palette.hasBorder ? 1 : 0,
      borderColor: palette.borderColor,
      backgroundColor: palette.backgroundColor,
      opacity: unavailable ? 0.5 : 1,
    },
    withIcon: { flexDirection: "row", gap: 8 },
    text: {
      flexShrink: 1,
      color: palette.foregroundColor,
      fontWeight: "700",
    },
  });

  return (
    <PressedButton
      style={[
        styles.container,
        stretch ? { width: "100%" } : width ? { width } : undefined,
        iconName && !loading ? styles.withIcon : undefined,
        customStyle,
      ]}
      activeOpacity={0.8}
      onPress={onPress}
      disabled={unavailable}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{
        ...(accessibilityState ?? {}),
        disabled: unavailable,
        selected,
      }}
      focusable
      pressedBackgroundColor={palette.pressedBackgroundColor}
      showShadow={showShadow}
      {...otherProps}
    >
      {loading ? (
        <ActivityIndicator
          size={
            textType === TextType.XSM
              ? 20
              : textType === TextType.SM
                ? 22
                : textType === TextType.L
                  ? 30
                  : textType === TextType.XL
                    ? 38
                    : textType === TextType.XXL
                      ? 38
                      : textType === TextType.LINK
                        ? 30
                        : 24
          }
          color={palette.foregroundColor}
        />
      ) : (
        <>
          {iconName ? (
            <Ionicons
              name={iconName}
              size={18}
              color={palette.foregroundColor}
              accessible={false}
            />
          ) : null}
          <ThemedText type={textType} style={styles.text}>
            {title}
          </ThemedText>
        </>
      )}
    </PressedButton>
  );
}

export default CustomButton;
