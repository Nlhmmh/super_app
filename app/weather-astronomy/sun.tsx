import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useWeatherAstronomy } from "@/contexts/WeatherAstronomyContext";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { getSolarInfo } from "@/services/weather-astronomy/astronomyService";
import { useTheme } from "@/theme/ThemeContext";
import { getPosition } from "suncalc";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";

function formatTime(date: Date | undefined, timezone: string, timeFormat: "12" | "24"): string {
  if (!date) return "--";
  return new Intl.DateTimeFormat(undefined, {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
    hour12: timeFormat === "12",
  }).format(date);
}

function duration(start: Date | undefined, end: Date | undefined): string {
  if (!start || !end) return "--";
  const minutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

export default function SunScreen() {
  useFeatureUsage("sunrise-sunset");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { location, units } = useWeatherAstronomy();
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const solar = useMemo(
    () => getSolarInfo(selectedDate, location.latitude, location.longitude),
    [selectedDate, location],
  );
  const position = useMemo(
    () => getPosition(new Date(), location.latitude, location.longitude),
    [location],
  );

  const trend = useMemo(() => {
    const values: number[] = [];
    for (let offset = 0; offset < 30; offset++) {
      const date = new Date(selectedDate);
      date.setDate(date.getDate() + offset);
      const info = getSolarInfo(date, location.latitude, location.longitude);
      values.push(info.sunrise && info.sunset ? (info.sunset.getTime() - info.sunrise.getTime()) / 60000 : 0);
    }
    return values;
  }, [selectedDate, location]);

  const sunProgress =
    solar.sunrise && solar.sunset
      ? Math.max(0, Math.min(1, (Date.now() - solar.sunrise.getTime()) / (solar.sunset.getTime() - solar.sunrise.getTime())))
      : 0;
  const arcX = 30 + sunProgress * 240;
  const arcY = 130 - Math.sin(sunProgress * Math.PI) * 88;
  const maxTrend = Math.max(...trend, 1);
  const minTrend = Math.min(...trend, 0);

  const shiftDate = (days: number) => {
    const next = new Date(selectedDate);
    next.setDate(next.getDate() + days);
    setSelectedDate(next);
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("weatherAstronomy.sunTitle")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 12 }}>
          <ThemedView style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <IconButton
              onIcon="chevron-back"
              offIcon="chevron-back"
              accessibilityLabel={t("everydayTools.worldClock.previousDay")}
              onPress={() => shiftDate(-1)}
              variant="subtle"
            />
            <ThemedView style={{ flex: 1, alignItems: "center" }}>
              <ThemedText bold>{selectedDate.toLocaleDateString()}</ThemedText>
            </ThemedView>
            <IconButton
              onIcon="chevron-forward"
              offIcon="chevron-forward"
              accessibilityLabel={t("everydayTools.worldClock.nextDay")}
              onPress={() => shiftDate(1)}
              variant="subtle"
            />
          </ThemedView>
          <CustomButton title={t("weatherAstronomy.today")} onPress={() => setSelectedDate(new Date())} variant="secondary" stretch />

          <ThemedView style={[styles.card, { backgroundColor: theme.primaryContainer }]}>
            <Svg width="100%" height={170} viewBox="0 0 300 170">
              <Line x1="20" y1="130" x2="280" y2="130" stroke={theme.onPrimaryContainer} strokeWidth="2" />
              <Path d="M30 130 A120 120 0 0 1 270 130" fill="none" stroke={theme.onPrimaryContainer} strokeOpacity="0.55" strokeWidth="3" />
              <Circle cx="30" cy="130" r="7" fill={theme.tertiary} />
              <Circle cx="270" cy="130" r="7" fill={theme.tertiary} />
              <Circle cx={arcX} cy={arcY} r="9" fill="#FFD166" />
              <SvgText x="30" y="155" textAnchor="middle" fill={theme.onPrimaryContainer} fontSize="11">{formatTime(solar.sunrise, location.timezone, units.timeFormat)}</SvgText>
              <SvgText x="270" y="155" textAnchor="middle" fill={theme.onPrimaryContainer} fontSize="11">{formatTime(solar.sunset, location.timezone, units.timeFormat)}</SvgText>
              <SvgText x="150" y="25" textAnchor="middle" fill={theme.onPrimaryContainer} fontSize="12">{t("weatherAstronomy.solarNoon")}</SvgText>
            </Svg>
          </ThemedView>

          <ThemedView style={styles.metricGrid}>
            {[
              [t("weatherAstronomy.sunrise"), formatTime(solar.sunrise, location.timezone, units.timeFormat)],
              [t("weatherAstronomy.sunset"), formatTime(solar.sunset, location.timezone, units.timeFormat)],
              [t("weatherAstronomy.solarNoon"), formatTime(solar.noon, location.timezone, units.timeFormat)],
              [t("weatherAstronomy.daylight"), duration(solar.sunrise, solar.sunset)],
              [t("weatherAstronomy.currentElevation"), `${(position.altitude * 180 / Math.PI).toFixed(1)}°`],
              [t("weatherAstronomy.currentAzimuth"), `${((position.azimuth * 180 / Math.PI + 180) % 360).toFixed(1)}°`],
            ].map(([label, value]) => (
              <ThemedView key={label} style={[styles.metric, { borderColor: theme.outlineVariant, backgroundColor: theme.surface }]}>
                <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>{label}</ThemedText>
                <ThemedText bold>{value}</ThemedText>
              </ThemedView>
            ))}
          </ThemedView>

          <ThemedText type={TextType.L} bold>{t("weatherAstronomy.twilight")}</ThemedText>
          {[
            [t("weatherAstronomy.civilDawn"), solar.civilDawn],
            [t("weatherAstronomy.civilDusk"), solar.civilDusk],
            [t("weatherAstronomy.nauticalDawn"), solar.nauticalDawn],
            [t("weatherAstronomy.nauticalDusk"), solar.nauticalDusk],
            [t("weatherAstronomy.astronomicalDawn"), solar.astronomicalDawn],
            [t("weatherAstronomy.astronomicalDusk"), solar.astronomicalDusk],
            [t("weatherAstronomy.goldenHour"), solar.goldenHour],
          ].map(([label, date]) => (
            <ThemedView key={label as string} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderColor: theme.outlineVariant }}>
              <ThemedText>{label as string}</ThemedText>
              <ThemedText bold>{formatTime(date as Date | undefined, location.timezone, units.timeFormat)}</ThemedText>
            </ThemedView>
          ))}

          <ThemedText type={TextType.L} bold>{t("weatherAstronomy.daylightTrend")}</ThemedText>
          <ThemedView style={[styles.trend, { backgroundColor: theme.surface, borderColor: theme.outlineVariant }]}>
            <Svg width="100%" height={120} viewBox="0 0 300 120">
              {trend.map((value, index) => {
                const width = 280 / Math.max(trend.length - 1, 1);
                const heightRange = Math.max(maxTrend - minTrend, 1);
                const y = 100 - ((value - minTrend) / heightRange) * 78;
                return index > 0 ? (
                  <Line
                    key={index}
                    x1={10 + (index - 1) * width}
                    y1={100 - ((trend[index - 1] - minTrend) / heightRange) * 78}
                    x2={10 + index * width}
                    y2={y}
                    stroke={theme.primary}
                    strokeWidth="3"
                  />
                ) : null;
              })}
            </Svg>
          </ThemedView>
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 8 },
  metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metric: { width: "31%", minHeight: 82, borderRadius: 16, borderWidth: 1, padding: 10, gap: 5 },
  trend: { height: 136, borderRadius: 18, borderWidth: 1, padding: 8 },
});
