import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useWeatherAstronomy, type WeatherUnits } from "@/contexts/WeatherAstronomyContext";
import { useTheme } from "@/theme/ThemeContext";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import { findNextMajorMoonPhase, getSolarInfo } from "@/services/weather-astronomy/astronomyService";
import CustomButton from "@/components/CustomButton";

function UnitRow({ title, options, value, onChange }: { title: string; options: { label: string; value: string }[]; value: string; onChange: (value: string) => void }) {
  const { theme } = useTheme();
  return (
    <ThemedView style={{ gap: 8 }}>
      <ThemedText bold>{title}</ThemedText>
      <ThemedView style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((option) => (
          <TouchableOpacity
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{
              checked: value === option.value,
              selected: value === option.value,
            }}
            onPress={() => onChange(option.value)}
            style={{ minHeight: 44, borderRadius: 14, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", backgroundColor: value === option.value ? theme.primaryContainer : theme.surface, borderWidth: 1, borderColor: value === option.value ? theme.primary : theme.outlineVariant }}
          >
            <ThemedText type={TextType.SM} bold style={{ color: value === option.value ? theme.onPrimaryContainer : theme.text }}>{option.label}</ThemedText>
          </TouchableOpacity>
        ))}
      </ThemedView>
    </ThemedView>
  );
}

export default function WeatherSettingsScreen() {
  const { t } = useTranslation();
  const { units, setUnits, location } = useWeatherAstronomy();
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [reminderError, setReminderError] = useState("");

  useEffect(() => {
    void AsyncStorage.getItem("weather_astronomy_reminders_v1").then((stored) => {
      if (!stored) return;
      try {
        const ids = JSON.parse(stored);
        setRemindersEnabled(Array.isArray(ids) && ids.length > 0);
      } catch {
        setRemindersEnabled(false);
      }
    });
  }, []);

  const toggleReminders = async () => {
    setReminderError("");
    if (remindersEnabled) {
      const storedIds = await AsyncStorage.getItem("weather_astronomy_reminders_v1");
      if (storedIds) {
        try {
          const ids = JSON.parse(storedIds) as string[];
          await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
        } catch {
          // Ignore corrupted reminder identifiers.
        }
      }
      await AsyncStorage.removeItem("weather_astronomy_reminders_v1");
      setRemindersEnabled(false);
      return;
    }
    const permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) {
      setReminderError(t("weatherAstronomy.notificationPermissionDenied"));
      return;
    }
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const solar = getSolarInfo(tomorrow, location.latitude, location.longitude);
    const ids: string[] = [];
    if (solar.sunrise) {
      const date = new Date(solar.sunrise.getTime() - 30 * 60 * 1000);
      if (date.getTime() > Date.now()) {
        ids.push(await Notifications.scheduleNotificationAsync({
          content: { title: t("weatherAstronomy.sunriseReminder"), body: `${location.name} · ${t("weatherAstronomy.sunrise")}` },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
        }));
      }
    }
    for (const phase of [0, 0.5] as const) {
      const date = findNextMajorMoonPhase(new Date(), phase);
      if (date.getTime() > Date.now()) {
        ids.push(await Notifications.scheduleNotificationAsync({
          content: {
            title: phase === 0 ? t("weatherAstronomy.newMoonReminder") : t("weatherAstronomy.fullMoonReminder"),
            body: `${location.name}`,
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
        }));
      }
    }
    await AsyncStorage.setItem("weather_astronomy_reminders_v1", JSON.stringify(ids));
    setRemindersEnabled(true);
  };
  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("weatherAstronomy.settings")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 18 }}>
          <UnitRow title={t("weatherAstronomy.temperature")} options={[{ label: "°C", value: "celsius" }, { label: "°F", value: "fahrenheit" }]} value={units.temperature} onChange={(value) => setUnits({ temperature: value as WeatherUnits["temperature"] })} />
          <UnitRow title={t("weatherAstronomy.wind")} options={[{ label: "km/h", value: "kmh" }, { label: "m/s", value: "ms" }, { label: "mph", value: "mph" }, { label: "kn", value: "knots" }]} value={units.wind} onChange={(value) => setUnits({ wind: value as WeatherUnits["wind"] })} />
          <UnitRow title={t("weatherAstronomy.pressure")} options={[{ label: "hPa", value: "hpa" }, { label: "kPa", value: "kpa" }, { label: "inHg", value: "inhg" }]} value={units.pressure} onChange={(value) => setUnits({ pressure: value as WeatherUnits["pressure"] })} />
          <UnitRow title={t("weatherAstronomy.precipitation")} options={[{ label: "mm", value: "mm" }, { label: "in", value: "in" }]} value={units.precipitation} onChange={(value) => setUnits({ precipitation: value as WeatherUnits["precipitation"] })} />
          <UnitRow title={t("weatherAstronomy.distance")} options={[{ label: "km", value: "km" }, { label: "mi", value: "mi" }]} value={units.distance} onChange={(value) => setUnits({ distance: value as WeatherUnits["distance"] })} />
          <UnitRow title={t("weatherAstronomy.timeFormat")} options={[{ label: "24-hour", value: "24" }, { label: "12-hour", value: "12" }]} value={units.timeFormat} onChange={(value) => setUnits({ timeFormat: value as WeatherUnits["timeFormat"] })} />
          <ThemedView style={{ gap: 8 }}>
            <ThemedText type={TextType.L} bold>{t("weatherAstronomy.notifications")}</ThemedText>
            <CustomButton
              title={remindersEnabled ? t("weatherAstronomy.disableReminders") : t("weatherAstronomy.enableReminders")}
              onPress={() => void toggleReminders()}
              variant={remindersEnabled ? "secondary" : "primary"}
              selected={remindersEnabled}
              stretch
            />
            {!!reminderError && <ThemedText type={TextType.ERROR}>{reminderError}</ThemedText>}
          </ThemedView>
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
