import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { BatteryState, useBatteryLevel, useBatteryState } from "expo-battery";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { TextType, ThemedText } from "../ThemedText";
import InfoCard from "./InfoCard";
import InfoSection from "./InfoSection";

const BatteryInfo = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const batteryLevel = useBatteryLevel();
  const batteryState = useBatteryState();

  const formattedBatteryLevel =
    Number.isFinite(batteryLevel) && batteryLevel >= 0 && batteryLevel <= 1
      ? `${Math.round(batteryLevel * 100)}%`
      : t("info.unknown");

  const formatBatteryState = (state: number) => {
    switch (state) {
      case BatteryState.UNPLUGGED:
        return t("info.unplugged");
      case BatteryState.CHARGING:
        return t("info.charging");
      case BatteryState.FULL:
        return t("info.full");
      case BatteryState.NOT_CHARGING:
        return t("info.not-charging");
      default:
        return t("info.unknown");
    }
  };

  return (
    <InfoSection title={t("info.battery-info")} icon="battery-charging-outline">
      <ThemedView
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 4,
          backgroundColor: "transparent",
        }}
      >
        <Ionicons
          name={
            batteryState === BatteryState.CHARGING
              ? "battery-charging"
              : "battery-half-outline"
          }
          size={36}
          color={theme.primary}
        />
        <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
          <ThemedText
            type={TextType.SM}
            style={{ color: theme.onSurfaceVariant }}
          >
            {t("info.current-battery-level")}
          </ThemedText>
          <ThemedText type={TextType.XXL} bold>
            {formattedBatteryLevel}
          </ThemedText>
        </ThemedView>
      </ThemedView>
      {Number.isFinite(batteryLevel) &&
        batteryLevel >= 0 &&
        batteryLevel <= 1 && (
          <ThemedView
            style={{
              height: 8,
              overflow: "hidden",
              borderRadius: 5,
              backgroundColor: theme.outlineVariant,
            }}
          >
            <ThemedView
              style={{
                width: `${batteryLevel * 100}%`,
                height: "100%",
                backgroundColor: theme.primary,
              }}
            />
          </ThemedView>
        )}
      <InfoCard
        title={t("info.current-battery-state")}
        info={formatBatteryState(batteryState)}
      />
    </InfoSection>
  );
};

export default BatteryInfo;
