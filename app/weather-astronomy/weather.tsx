import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { useWeatherAstronomy } from "@/contexts/WeatherAstronomyContext";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { useForecast } from "@/hooks/weather-astronomy/useForecast";
import { useTheme } from "@/theme/ThemeContext";
import { getWeatherCodeLabel, getWeatherIcon } from "@/utils/weather-astronomy/weatherCodes";
import { convertPrecipitation, convertPressure, convertTemperature, convertWind } from "@/utils/weather-astronomy/unitConversion";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

export default function WeatherDashboard() {
  useFeatureUsage("weather-dashboard");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { location, units } = useWeatherAstronomy();
  const { forecast, loading, stale, fetchedAt, error: forecastError, load } = useForecast(location);
  const error = forecastError ? t(`weatherAstronomy.${forecastError}`) : "";
  const [selectedDay, setSelectedDay] = useState(0);

  const temperature = (value: number | null) => {
    const converted = convertTemperature(value, units.temperature);
    return converted === null ? "--" : `${Math.round(converted)}°${units.temperature === "celsius" ? "C" : "F"}`;
  };
  const wind = (value: number | null) => {
    const converted = convertWind(value, units.wind);
    if (converted === null) return "--";
    const suffix = units.wind === "kmh" ? "km/h" : units.wind === "ms" ? "m/s" : units.wind === "mph" ? "mph" : "kn";
    return `${Math.round(converted)} ${suffix}`;
  };
  const pressure = (value: number | null) => {
    const converted = convertPressure(value, units.pressure);
    if (converted === null) return "--";
    return `${converted.toFixed(units.pressure === "inhg" ? 2 : 1)} ${units.pressure === "hpa" ? "hPa" : units.pressure === "kpa" ? "kPa" : "inHg"}`;
  };
  const precipitation = (value: number | null) => {
    const converted = convertPrecipitation(value, units.precipitation);
    return converted === null ? "--" : `${converted.toFixed(units.precipitation === "in" ? 2 : 1)} ${units.precipitation}`;
  };

  const hourly = useMemo(() => forecast?.hourly.slice(0, 48) ?? [], [forecast]);
  const daily = forecast?.daily ?? [];
  const current = forecast?.current;
  const dailySelected = daily[selectedDay];

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("weatherAstronomy.weatherTitle")}
        rightElement={
          <IconButton
            onIcon="location-outline"
            offIcon="location-outline"
            accessibilityLabel={t("weatherAstronomy.locations")}
            onPress={() => router.push("/weather-astronomy/locations")}
            variant="subtle"
            size={22}
            touchTargetSize={44}
            color={theme.primary}
          />
        }
      />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 12 }}>
          <ThemedView style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <ThemedView>
              <ThemedText type={TextType.L} bold>{location.name}</ThemedText>
              {stale && fetchedAt && <ThemedText type={TextType.XSM} style={{ color: theme.error }}>{t("weatherAstronomy.outdatedData")}</ThemedText>}
            </ThemedView>
            <CustomButton title={loading ? t("weatherAstronomy.refreshing") : t("weatherAstronomy.refresh")} onPress={() => void load(false)} variant="secondary" loading={loading} disabled={loading} />
          </ThemedView>

          {!!error && <ThemedText type={TextType.ERROR}>{error}</ThemedText>}
          {loading && !forecast && <ActivityIndicator color={theme.primary} size="large" />}

          {current && (
            <>
              <ThemedView style={{ minHeight: 180, borderRadius: 24, backgroundColor: theme.primaryContainer, padding: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <ThemedView style={{ backgroundColor: "transparent" }}>
                  <ThemedText type={TextType.XXL} bold style={{ color: theme.onPrimaryContainer }}>{temperature(current.temperature)}</ThemedText>
                  <ThemedText bold style={{ color: theme.onPrimaryContainer }}>{getWeatherCodeLabel(current.weatherCode)}</ThemedText>
                  <ThemedText type={TextType.SM} style={{ color: theme.onPrimaryContainer, marginTop: 4 }}>
                    {t("weatherAstronomy.feelsLike")} {temperature(current.apparentTemperature)}
                  </ThemedText>
                </ThemedView>
                <Ionicons name={getWeatherIcon(current.weatherCode, current.isDay)} size={72} color={theme.onPrimaryContainer} />
              </ThemedView>

              <ThemedView style={styles.metricGrid}>
                {[
                  ["humidity", "water", `${Math.round(current.humidity ?? 0)}%`],
                  ["pressure", "speedometer", pressure(current.pressure)],
                  ["wind", "navigate", wind(current.windSpeed)],
                  ["gusts", "flag", wind(current.windGusts)],
                  ["precipitation", "rainy", precipitation(current.precipitation)],
                  ["cloudCover", "cloud", `${Math.round(current.cloudCover ?? 0)}%`],
                ].map(([key, icon, value]) => (
                  <ThemedView key={key} style={[styles.metric, { borderColor: theme.outlineVariant, backgroundColor: theme.surface }]}>
                    <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color={theme.primary} />
                    <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>{t(`weatherAstronomy.${key}`)}</ThemedText>
                    <ThemedText bold>{value}</ThemedText>
                  </ThemedView>
                ))}
              </ThemedView>

              <ThemedText type={TextType.L} bold>{t("weatherAstronomy.hourlyForecast")}</ThemedText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {hourly.slice(0, 24).map((item) => (
                  <ThemedView key={item.time} style={[styles.hourCard, { backgroundColor: theme.surface, borderColor: theme.outlineVariant }]}>
                    <ThemedText type={TextType.XSM}>{item.time.slice(11, 16)}</ThemedText>
                    <Ionicons name={getWeatherIcon(item.weatherCode)} size={24} color={theme.primary} />
                    <ThemedText bold>{temperature(item.temperature)}</ThemedText>
                    <ThemedText type={TextType.XSM} style={{ color: theme.primary }}>{item.precipitationProbability ?? 0}%</ThemedText>
                  </ThemedView>
                ))}
              </ScrollView>

              <ThemedText type={TextType.L} bold>{t("weatherAstronomy.temperatureChart")}</ThemedText>
              <ThemedView style={[styles.chart, { backgroundColor: theme.surface, borderColor: theme.outlineVariant }]}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <ThemedView style={{ height: 112, flexDirection: "row", alignItems: "flex-end", gap: 5, paddingHorizontal: 4 }}>
                    {hourly.slice(0, 24).map((item) => {
                      const value = convertTemperature(item.temperature, units.temperature) ?? 0;
                      return (
                        <View
                          key={item.time}
                          style={{ width: 22, height: 104, alignItems: "center", justifyContent: "flex-end" }}
                        >
                          <ThemedView style={{ width: 14, height: Math.max(8, Math.min(92, 40 + value)), borderRadius: 7, backgroundColor: theme.primary }} />
                        </View>
                      );
                    })}
                  </ThemedView>
                </ScrollView>
              </ThemedView>

              <ThemedText type={TextType.L} bold>{t("weatherAstronomy.dailyForecast")}</ThemedText>
              {daily.map((item, index) => (
                <TouchableOpacity
                  key={item.date}
                  accessibilityRole="radio"
                  accessibilityLabel={`${t("weatherAstronomy.dailyForecast")} ${item.date}`}
                  accessibilityState={{ selected: selectedDay === index, checked: selectedDay === index }}
                  onPress={() => setSelectedDay(index)}
                  style={[styles.dayRow, { borderColor: selectedDay === index ? theme.primary : theme.outlineVariant, backgroundColor: theme.surface }]}
                >
                  <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                    <ThemedText bold>{item.date}</ThemedText>
                    <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>{t(`weatherCodes.${getWeatherCodeLabel(item.weatherCode).replaceAll(" ", "-").toLowerCase()}`, { defaultValue: getWeatherCodeLabel(item.weatherCode) })}</ThemedText>
                  </ThemedView>
                  <Ionicons name={getWeatherIcon(item.weatherCode)} size={24} color={theme.primary} />
                  <ThemedText bold>{temperature(item.tempMax)} / {temperature(item.tempMin)}</ThemedText>
                  <ThemedText type={TextType.XSM} style={{ color: theme.primary }}>{item.precipitationProbability ?? 0}%</ThemedText>
                </TouchableOpacity>
              ))}
              {dailySelected && (
                <ThemedView style={[styles.detailCard, { backgroundColor: theme.secondaryContainer }]}>
                  <ThemedText bold>{dailySelected.date}</ThemedText>
                  <ThemedText type={TextType.SM}>{t("weatherAstronomy.precipitation")}: {precipitation(dailySelected.precipitation)}</ThemedText>
                  <ThemedText type={TextType.SM}>{t("weatherAstronomy.wind")}: {wind(dailySelected.windSpeed)}</ThemedText>
                  <ThemedText type={TextType.SM}>UV: {dailySelected.uvIndex ?? "--"}</ThemedText>
                </ThemedView>
              )}
              {fetchedAt && <ThemedText type={TextType.XSM} style={{ color: theme.textTint, textAlign: "center" }}>{t("weatherAstronomy.lastUpdated")}: {new Date(fetchedAt).toLocaleString()}</ThemedText>}
            </>
          )}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metric: { width: "31%", minHeight: 88, borderRadius: 16, borderWidth: 1, padding: 10, gap: 4 },
  hourCard: { width: 88, height: 120, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 5 },
  dayRow: { minHeight: 72, borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", padding: 12, gap: 10 },
  detailCard: { borderRadius: 16, padding: 14, gap: 4 },
  chart: { height: 128, borderRadius: 18, borderWidth: 1, padding: 8 },
});
