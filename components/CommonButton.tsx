import { TextType, ThemedText } from "@/components/ThemedText";
import PressedButton from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { type StyleProp, type ViewStyle } from "react-native";

type Props = {
  iconName?: keyof typeof Ionicons.glyphMap;
  text: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  iconSize?: number;
  textType?: TextType;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
  textColor?: string;
  iconColor?: string;
  bold?: boolean;
};

const CommonButton = ({
  iconName,
  text,
  onPress,
  variant = "primary",
  iconSize = 24,
  textType = TextType.M,
  style,
  disabled = false,
  accessibilityLabel,
  textColor,
  iconColor,
  bold = false,
}: Props) => {
  const { theme } = useTheme();
  const isPrimary = variant === "primary";

  return (
    <PressedButton
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? text}
      disabled={disabled}
      onPress={onPress}
      activeOpacity={0.8}
      style={[
        {
          justifyContent: "center",
          alignItems: "center",
          borderWidth: 0.2,
          borderColor: theme.outline,
          borderRadius: 12,
          padding: 12,
          gap: 4,
          backgroundColor: isPrimary
            ? theme.primaryContainer
            : theme.secondaryContainer,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {iconName && (
        <Ionicons
          name={iconName}
          size={iconSize}
          color={
            iconColor ??
            (isPrimary ? theme.onPrimaryContainer : theme.onSecondaryContainer)
          }
        />
      )}
      <ThemedText
        type={textType}
        bold={bold}
        style={{
          textAlign: "center",
          color:
            textColor ??
            (isPrimary ? theme.onPrimaryContainer : theme.onSecondaryContainer),
        }}
      >
        {text}
      </ThemedText>
    </PressedButton>
  );
};

export default CommonButton;
