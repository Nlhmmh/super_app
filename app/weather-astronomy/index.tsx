import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { useWeatherAstronomy } from "@/contexts/WeatherAstronomyContext";
import HeaderActionButton from "@/components/HeaderActionButton";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";

export default function WeatherAstronomyHub() {
  useFeatureUsage("weather-astronomy");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { location } = useWeatherAstronomy();

  const items = [
    { id: "weather", title: t("weatherAstronomy.weatherTitle"), description: t("weatherAstronomy.weatherDescription"), icon: "cloudy-outline" as const, route: "/weather-astronomy/weather" },
    { id: "sun", title: t("weatherAstronomy.sunTitle"), description: t("weatherAstronomy.sunDescription"), icon: "sunny-outline" as const, route: "/weather-astronomy/sun" },
    { id: "moon", title: t("weatherAstronomy.moonTitle"), description: t("weatherAstronomy.moonDescription"), icon: "moon-outline" as const, route: "/weather-astronomy/moon" },
  ];

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("weatherAstronomy.title")}
        rightElement={
          <HeaderActionButton
            icon="help-circle-outline"
            accessibilityLabel={t("weatherAstronomy.help")}
            onPress={() => router.push("/weather-astronomy/help")}
          />
        }
      />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 12 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${location.name}, ${location.country || location.timezone}`}
            onPress={() => router.push("/weather-astronomy/locations")}
            style={{ minHeight: 72, borderRadius: 20, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: theme.primaryContainer }}
          >
            <Ionicons name="location" size={24} color={theme.onPrimaryContainer} />
            <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
              <ThemedText bold style={{ color: theme.onPrimaryContainer }}>{location.name}</ThemedText>
              <ThemedText type={TextType.XSM} style={{ color: theme.onPrimaryContainer }}>
                {location.country || location.timezone}
              </ThemedText>
            </ThemedView>
            <Ionicons name="chevron-forward" size={20} color={theme.onPrimaryContainer} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("weatherAstronomy.settings")}
            onPress={() => router.push("/weather-astronomy/settings")}
            style={{ minHeight: 56, borderRadius: 16, borderWidth: 1, borderColor: theme.outlineVariant, backgroundColor: theme.surface, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14 }}
          >
            <Ionicons name="settings-outline" size={22} color={theme.primary} />
            <ThemedText type={TextType.M} bold style={{ flex: 1 }}>{t("weatherAstronomy.settings")}</ThemedText>
            <Ionicons name="chevron-forward" size={20} color={theme.textTint} />
          </TouchableOpacity>
          {items.map((item) => (
            <TouchableOpacity
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => router.push(item.route as never)}
              style={{ minHeight: 112, borderRadius: 20, borderWidth: 1, borderColor: theme.outlineVariant, backgroundColor: theme.surface, flexDirection: "row", alignItems: "center", gap: 14, padding: 16 }}
            >
              <ThemedView style={{ width: 54, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: theme.secondaryContainer }}>
                <Ionicons name={item.icon} size={30} color={theme.onSecondaryContainer} />
              </ThemedView>
              <ThemedView style={{ flex: 1, gap: 4, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.L} bold>{item.title}</ThemedText>
                <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>{item.description}</ThemedText>
              </ThemedView>
              <Ionicons name="chevron-forward" size={20} color={theme.textTint} />
            </TouchableOpacity>
          ))}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
