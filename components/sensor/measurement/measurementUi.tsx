import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import CommonButton from "@/components/CommonButton";

export function Panel({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        padding: 16,
        gap: 16,
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        borderRadius: 24,
        backgroundColor: theme.surface,
      }}
    >
      {children}
    </ThemedView>
  );
}

export function ValueReadout({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flex: 1,
        alignItems: "center",
        gap: 2,
        paddingVertical: 12,
        borderRadius: 16,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {label}
      </ThemedText>
      <ThemedText type={TextType.XL} bold style={{ color: theme.primary }}>
        {value}
        {unit}
      </ThemedText>
    </ThemedView>
  );
}

export function AlertSettings({
  haptics,
  sound,
  onToggleHaptics,
  onToggleSound,
}: {
  haptics: boolean;
  sound: boolean;
  onToggleHaptics: () => void;
  onToggleSound: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Panel>
      <ThemedText type={TextType.L} bold>
        {t("sensor.alert-options")}
      </ThemedText>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ActionButton
          icon={haptics ? "phone-portrait" : "phone-portrait-outline"}
          label={`${t("sensor.vibration-alert")}: ${t(haptics ? "sensor.on" : "sensor.off")}`}
          onPress={onToggleHaptics}
          secondary={!haptics}
          selected={haptics}
        />
        <ActionButton
          icon={sound ? "volume-high" : "volume-mute"}
          label={`${t("sensor.sound-alert")}: ${t(sound ? "sensor.on" : "sensor.off")}`}
          onPress={onToggleSound}
          secondary={!sound}
          selected={sound}
        />
      </ThemedView>
    </Panel>
  );
}

export function ActionButton({
  icon,
  label,
  onPress,
  secondary = false,
  destructive = false,
  selected = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  secondary?: boolean;
  destructive?: boolean;
  selected?: boolean;
}) {
  return (
    <CommonButton
      iconName={icon}
      text={label}
      onPress={onPress}
      variant={
        destructive ? "destructive" : secondary ? "secondary" : "primary"
      }
      size="small"
      selected={selected}
      style={{ flex: 1, minHeight: 48, flexDirection: "row", gap: 6 }}
    />
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, selected }}
      onPress={onPress}
      style={{
        flex: 1,
        alignItems: "center",
        minHeight: 44,
        justifyContent: "center",
        paddingVertical: 10,
        borderRadius: 14,
        backgroundColor: selected
          ? theme.primaryContainer
          : theme.surfaceVariant,
      }}
    >
      <ThemedText
        type={TextType.SM}
        bold={selected}
        style={{
          color: selected ? theme.onPrimaryContainer : theme.textTint,
        }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

export function Notice({ message }: { message: string }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        padding: 14,
        borderRadius: 14,
        backgroundColor: theme.errorContainer,
      }}
    >
      <Ionicons name="warning-outline" size={20} color={theme.error} />
      <ThemedText style={{ flex: 1, color: theme.onErrorContainer }}>
        {message}
      </ThemedText>
    </ThemedView>
  );
}
