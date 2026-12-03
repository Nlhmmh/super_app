import { TextType, ThemedText } from "@/components/ThemedText";
import TouchableOpacity from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  accessibilityLabel: string;
  onPress: () => void;
  label?: string;
};

export default function HeaderActionButton({
  icon,
  accessibilityLabel,
  onPress,
  label,
}: Props) {
  const { theme } = useTheme();

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      activeOpacity={0.8}
      style={{
        minWidth: 42,
        minHeight: 42,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        paddingHorizontal: label ? 10 : 0,
        borderRadius: 21,
        backgroundColor: theme.primaryContainer,
      }}
    >
      <Ionicons name={icon} size={22} color={theme.onPrimaryContainer} />
      {label && (
        <ThemedText
          type={TextType.XSM}
          bold
          style={{ color: theme.onPrimaryContainer }}
        >
          {label}
        </ThemedText>
      )}
    </TouchableOpacity>
  );
}
