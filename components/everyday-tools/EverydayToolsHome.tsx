import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import HeaderActionButton from "@/components/HeaderActionButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";

const tools = [
  {
    featureId: "currency-converter",
    route: "/everyday-tools/currency-converter",
    icon: "cash-outline" as const,
    title: "everydayTools.currency.title",
    description: "everydayTools.currency.description",
  },
  {
    featureId: "world-clock",
    route: "/everyday-tools/world-clock",
    icon: "earth-outline" as const,
    title: "everydayTools.worldClock.title",
    description: "everydayTools.worldClock.description",
  },
  {
    featureId: "timezone-converter",
    route: "/everyday-tools/timezone-converter",
    icon: "swap-horizontal-outline" as const,
    title: "everydayTools.timezone.title",
    description: "everydayTools.timezone.description",
  },
];

export default function EverydayToolsHome() {
  useFeatureUsage("everyday-tools");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const preferences = useFeaturePreferences();

  function openTool(featureId: string, route: string) {
    preferences.recordFeatureUsage(featureId);
    router.push(route as never);
  }

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("everydayTools.title")}
        rightElement={
          <HeaderActionButton
            icon="help-circle-outline"
            accessibilityLabel={t("everydayTools.helpButtonLabel")}
            onPress={() => router.push("/everyday-tools/help")}
          />
        }
      />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 12 }}>
          <ThemedText type={TextType.SM}>
            {t("everydayTools.description")}
          </ThemedText>
          {tools.map((tool) => (
            <TouchableOpacity
              key={tool.featureId}
              accessibilityRole="button"
              accessibilityLabel={`${t(tool.title)}. ${t(tool.description)}`}
              onPress={() => openTool(tool.featureId, tool.route)}
              style={{
                minHeight: 112,
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
                padding: 18,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: theme.outlineVariant,
                backgroundColor: theme.surface,
              }}
            >
              <ThemedView
                style={{
                  width: 52,
                  height: 52,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 18,
                  backgroundColor: theme.primaryContainer,
                }}
              >
                <Ionicons
                  name={tool.icon}
                  size={27}
                  color={theme.onPrimaryContainer}
                />
              </ThemedView>
              <ThemedView
                style={{ flex: 1, gap: 4, backgroundColor: "transparent" }}
              >
                <ThemedText type={TextType.L} bold>
                  {t(tool.title)}
                </ThemedText>
                <ThemedText type={TextType.SM}>
                  {t(tool.description)}
                </ThemedText>
              </ThemedView>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.onSurfaceVariant}
              />
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("everydayTools.settingsTitle")}
            onPress={() => router.push("/everyday-tools/settings")}
            style={{
              minHeight: 72,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 16,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
            }}
          >
            <Ionicons
              name="settings-outline"
              size={24}
              color={theme.onSurfaceVariant}
            />
            <ThemedText type={TextType.M} bold style={{ flex: 1 }}>
              {t("everydayTools.settingsTitle")}
            </ThemedText>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.onSurfaceVariant}
            />
          </TouchableOpacity>
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
