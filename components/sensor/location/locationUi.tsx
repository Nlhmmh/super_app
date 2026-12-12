import { type ToolStatus } from "@/hooks/sensor/useLocationFeed";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import CommonButton from "@/components/CommonButton";
import { Linking } from "react-native";

export function LocationStatus({ status }: { status: ToolStatus }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const color =
    status === "active"
      ? theme.tertiary
      : status === "searching" || status === "checking"
        ? theme.accentBlue
        : status === "stopped"
          ? theme.textTint
          : theme.error;
  return (
    <ThemedView style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons
        name={status === "active" ? "navigate-circle" : "location-outline"}
        size={18}
        color={color}
      />
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t(`sensor.location.status-${status}`)}
      </ThemedText>
    </ThemedView>
  );
}

export function LocationIssue({
  status,
  onRetry,
}: {
  status: ToolStatus;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [actionError, setActionError] = useState(false);
  if (
    status !== "permission-denied" &&
    status !== "services-disabled" &&
    status !== "error"
  ) {
    return null;
  }
  return (
    <>
      <Notice message={t(locationMessageKey(status))} />
      {status !== "error" && (
        <ToolButton
          icon="settings-outline"
          label={t("sensor.location.open-settings")}
          onPress={() => void openLocationSettings(setActionError)}
        />
      )}
      <ToolButton
        icon="refresh-outline"
        label={t("sensor.location.retry")}
        onPress={onRetry}
        secondary
      />
      {actionError && <Notice message={t("sensor.location.action-error")} />}
    </>
  );
}

export function ToolPanel({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        padding: 16,
        gap: 14,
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

export function ValueCard({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit: string;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flex: 1,
        minWidth: "28%",
        alignItems: "center",
        gap: 2,
        padding: 10,
        borderRadius: 14,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText
        type={TextType.XSM}
        style={{ color: theme.textTint, textAlign: "center" }}
      >
        {label}
      </ThemedText>
      <ThemedText type={TextType.M} bold style={{ textAlign: "center" }}>
        {value}
        {unit}
      </ThemedText>
    </ThemedView>
  );
}

export function ToolButton({
  icon,
  label,
  onPress,
  secondary = false,
  destructive = false,
  selected = false,
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  secondary?: boolean;
  destructive?: boolean;
  selected?: boolean;
  disabled?: boolean;
}) {
  return (
    <CommonButton
      iconName={icon}
      text={label}
      onPress={onPress}
      disabled={disabled}
      variant={
        destructive ? "destructive" : secondary ? "secondary" : "primary"
      }
      size="small"
      selected={selected}
      style={{ flex: 1, minHeight: 48, flexDirection: "row", gap: 6 }}
    />
  );
}

export function ToolChip({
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
        padding: 10,
        borderRadius: 14,
        backgroundColor: selected
          ? theme.primaryContainer
          : theme.surfaceVariant,
      }}
    >
      <ThemedText
        type={TextType.SM}
        bold={selected}
        style={{ color: selected ? theme.onPrimaryContainer : theme.textTint }}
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
        padding: 12,
        borderRadius: 14,
        backgroundColor: theme.errorContainer,
      }}
    >
      <Ionicons
        name="information-circle-outline"
        size={20}
        color={theme.error}
      />
      <ThemedText style={{ flex: 1, color: theme.onErrorContainer }}>
        {message}
      </ThemedText>
    </ThemedView>
  );
}

export function locationMessageKey(status: ToolStatus) {
  if (status === "permission-denied")
    return "sensor.location.permission-denied";
  if (status === "services-disabled")
    return "sensor.location.services-disabled";
  if (status === "searching" || status === "checking")
    return "sensor.location.searching";
  if (status === "error") return "sensor.location.error";
  return "sensor.location.waiting-fix";
}

export async function openLocationSettings(onError: (failed: boolean) => void) {
  try {
    await Linking.openSettings();
    onError(false);
  } catch (error) {
    console.error("Failed to open location settings:", error);
    onError(true);
  }
}

export function formatNullable(value: number | null, decimals: number) {
  return value === null || !Number.isFinite(value)
    ? "—"
    : value.toFixed(decimals);
}

export function formatDuration(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function formatDistance(meters: number, unit: "km" | "m" | "mi") {
  if (unit === "m") return `${meters.toFixed(0)} m`;
  if (unit === "mi") return `${(meters / 1609.344).toFixed(2)} mi`;
  return `${(meters / 1000).toFixed(2)} km`;
}
