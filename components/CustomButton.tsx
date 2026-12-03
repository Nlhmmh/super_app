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

type Props = {
  title: string;
  onPress: (event: GestureResponderEvent) => void;
  variant?: "primary" | "secondary" | "tertiary";
  large?: boolean;
  textType?: TextType;
  loading?: boolean;
  disabled?: boolean;
  stretch?: boolean;
  width?: DimensionValue;
} & React.ComponentProps<typeof PressedButton>;

function CustomButton({
  title,
  onPress,
  variant = "primary",
  large = false,
  textType = TextType.M,
  loading = false,
  disabled = false,
  stretch = false,
  width,
  ...otherProps
}: Props) {
  const { theme } = useTheme();

  const styles = StyleSheet.create({
    container: {
      borderRadius: 32,
      alignItems: "center",
      justifyContent: "center",
    },
    primaryContainer: {
      backgroundColor: theme.primaryContainer,
      paddingHorizontal: 16,
      paddingVertical: large ? 16 : 8,
    },
    secondaryContainer: {
      backgroundColor: theme.secondaryContainer,
      paddingHorizontal: 16,
      paddingVertical: large ? 16 : 8,
    },
    tertiaryContainer: {
      backgroundColor: theme.tertiaryContainer,
      paddingHorizontal: 16,
      paddingVertical: large ? 16 : 8,
    },
    disabledContainer: {
      opacity: 0.5,
    },
    primaryText: {
      color: theme.onPrimaryContainer,
      fontWeight: "700",
    },
    secondaryText: {
      color: theme.onSecondaryContainer,
      fontWeight: "700",
    },
    tertiaryText: {
      color: theme.onSecondaryContainer,
      fontWeight: "700",
    },
  });

  return (
    <PressedButton
      style={[
        styles.container,
        variant === "primary" ? styles.primaryContainer : undefined,
        variant === "secondary" ? styles.secondaryContainer : undefined,
        variant === "tertiary" ? styles.tertiaryContainer : undefined,
        disabled && styles.disabledContainer,
        stretch ? { width: "100%" } : width ? { width } : undefined,
      ]}
      activeOpacity={0.8}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      focusable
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
          color={variant === "primary" ? theme.text : theme.textTint}
        />
      ) : (
        <ThemedText
          type={textType}
          style={[
            variant === "secondary"
              ? styles.secondaryText
              : variant === "tertiary"
                ? styles.tertiaryText
                : styles.primaryText,
          ]}
        >
          {title}
        </ThemedText>
      )}
    </PressedButton>
  );
}

export default CustomButton;
