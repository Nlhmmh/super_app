import CustomButton from "@/components/CustomButton";
import { TextType } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { Alert } from "react-native";

export const formatBytes = (bytes: number | null | undefined): string => {
  if (
    bytes === null ||
    bytes === undefined ||
    !Number.isFinite(bytes) ||
    bytes < 0
  )
    return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
};

export const formatTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

export function reportMediaAction(
  action: Promise<unknown>,
  translate: (key: string) => string,
): void {
  void action.catch((error: unknown) => {
    console.error("Media Tools action failed:", error);
    Alert.alert(
      translate("general.error"),
      error instanceof Error
        ? error.message
        : translate("mediaTools.actionFailed"),
    );
  });
}

export function ActionButton({
  label,
  icon,
  onPress,
  tone = "primary",
  disabled = false,
  selected = false,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  tone?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  selected?: boolean;
}) {
  return (
    <CustomButton
      title={label}
      iconName={icon}
      textType={TextType.SM}
      variant={tone === "danger" ? "destructive" : tone}
      size="small"
      selected={selected}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 46,
        flexDirection: "row",
      }}
    />
  );
}

export function SurfaceCard({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        gap: 10,
        padding: 16,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        backgroundColor: theme.surface,
      }}
    >
      {children}
    </ThemedView>
  );
}
