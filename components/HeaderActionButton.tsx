import { TextType, ThemedText } from "@/components/ThemedText";
import TouchableOpacity from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import {
  getButtonPalette,
  getButtonSize,
  type ButtonSize,
  type TextButtonVariant,
} from "@/theme/buttonTokens";
import { ActivityIndicator } from "react-native";

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  accessibilityLabel: string;
  onPress: () => void;
  label?: string;
  variant?: TextButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  selected?: boolean;
  pressedBackgroundColor?: string;
};

export default function HeaderActionButton({
  icon,
  accessibilityLabel,
  onPress,
  label,
  variant = "primary",
  size = "medium",
  loading = false,
  disabled = false,
  selected = false,
  pressedBackgroundColor,
}: Props) {
  const { theme } = useTheme();
  const unavailable = disabled || loading;
  const palette = getButtonPalette(theme, variant, selected);
  const sizeTokens = getButtonSize(size);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={unavailable}
      accessibilityState={{ disabled: unavailable, selected, busy: loading }}
      pressedBackgroundColor={
        pressedBackgroundColor ?? palette.pressedBackgroundColor
      }
      activeOpacity={0.8}
      style={{
        minWidth: sizeTokens.minHeight,
        minHeight: sizeTokens.minHeight,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        paddingHorizontal: label ? sizeTokens.horizontalPadding : 0,
        borderRadius: sizeTokens.radius,
        borderWidth: palette.hasBorder ? 1 : 0,
        borderColor: palette.borderColor,
        backgroundColor: palette.backgroundColor,
        opacity: unavailable ? 0.5 : 1,
      }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.foregroundColor} />
      ) : (
        <Ionicons name={icon} size={22} color={palette.foregroundColor} />
      )}
      {label && !loading && (
        <ThemedText
          type={TextType.XSM}
          bold
          style={{ color: palette.foregroundColor }}
        >
          {label}
        </ThemedText>
      )}
    </TouchableOpacity>
  );
}
