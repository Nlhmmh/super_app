import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";

const GUIDES = [
  {
    id: "phone-info",
    route: "/utilities/phone-info",
    icon: "phone-portrait-outline",
  },
  {
    id: "network",
    route: "/utilities/network",
    icon: "globe-outline",
  },
  {
    id: "speed-test",
    route: "/utilities/speed-test",
    icon: "speedometer-outline",
  },
  {
    id: "battery",
    route: "/utilities/battery",
    icon: "battery-charging-outline",
  },
  {
    id: "diagnostics",
    route: "/utilities/diagnostics",
    icon: "hardware-chip-outline",
  },
  {
    id: "flashlight",
    route: "/utilities/flashlight",
    icon: "flashlight-outline",
  },
  {
    id: "screen-light",
    route: "/utilities/screen-light",
    icon: "sunny-outline",
  },
] as const;

export default function UtilitiesHelpScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("utilities.help.title")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 12 }}>
          <ThemedText type={TextType.SM}>
            {t("utilities.help.intro")}
          </ThemedText>
          {GUIDES.map(({ id, route, icon }) => (
            <ThemedView
              key={id}
              style={{
                gap: 10,
                padding: 16,
                borderRadius: 18,
                backgroundColor: theme.surfaceVariant,
              }}
            >
              <ThemedView
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  backgroundColor: "transparent",
                }}
              >
                <Ionicons
                  name={icon}
                  size={22}
                  color={theme.onSurfaceVariant}
                />
                <ThemedText type={TextType.L} bold style={{ flex: 1 }}>
                  {t(`utilities.help.guides.${id}.title`)}
                </ThemedText>
              </ThemedView>
              <ThemedText type={TextType.SM}>
                {t(`utilities.help.guides.${id}.description`)}
              </ThemedText>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => router.push(route)}
                style={{
                  minHeight: 42,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  borderRadius: 14,
                  backgroundColor: theme.primaryContainer,
                }}
              >
                <ThemedText bold style={{ color: theme.onPrimaryContainer }}>
                  {t("utilities.help.open")}
                </ThemedText>
                <Ionicons
                  name="arrow-forward"
                  size={18}
                  color={theme.onPrimaryContainer}
                />
              </TouchableOpacity>
            </ThemedView>
          ))}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
