import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useWeatherAstronomy } from "@/contexts/WeatherAstronomyContext";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { findNextMajorMoonPhase, getMoonInfo } from "@/services/weather-astronomy/astronomyService";
import { useTheme } from "@/theme/ThemeContext";
import { gregorianToMyanmar } from "@/utils/myanmarCalendar";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import Svg, { Circle, ClipPath, Defs, Line, Rect } from "react-native-svg";

const PHASE_NAMES: Record<ReturnType<typeof getMoonInfo>["phaseName"], string> = {
  newMoon: "newMoon",
  waxingCrescent: "waxingCrescent",
  firstQuarter: "firstQuarter",
  waxingGibbous: "waxingGibbous",
  fullMoon: "fullMoon",
  waningGibbous: "waningGibbous",
  lastQuarter: "lastQuarter",
  waningCrescent: "waningCrescent",
};

function formatTime(date: Date | undefined, timezone: string, timeFormat: "12" | "24"): string {
  if (!date || Number.isNaN(date.getTime())) return "--";
  return new Intl.DateTimeFormat(undefined, { timeZone: timezone, hour: "numeric", minute: "2-digit", hour12: timeFormat === "12" }).format(date);
}

export default function MoonScreen() {
  useFeatureUsage("moon-phase");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { location, units } = useWeatherAstronomy();
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const moon = useMemo(
    () => getMoonInfo(selectedDate, location.latitude, location.longitude),
    [selectedDate, location],
  );
  const myanmar = useMemo(() => gregorianToMyanmar(selectedDate), [selectedDate]);
  const illumination = Math.round(moon.fraction * 100);
  const lunarCycle = useMemo(() => {
    const values: number[] = [];
    for (let offset = -14; offset <= 14; offset++) {
      const date = new Date(selectedDate);
      date.setDate(date.getDate() + offset);
      values.push(getMoonInfo(date, location.latitude, location.longitude).fraction * 100);
    }
    return values;
  }, [selectedDate, location]);

  const events = useMemo(() => [
    { phase: 0, label: "newMoon" },
    { phase: 0.25, label: "firstQuarter" },
    { phase: 0.5, label: "fullMoon" },
    { phase: 0.75, label: "lastQuarter" },
  ].map((event) => ({ ...event, date: findNextMajorMoonPhase(selectedDate, event.phase) })).sort((a, b) => a.date.getTime() - b.date.getTime()), [selectedDate]);

  const shiftDate = (days: number) => {
    const next = new Date(selectedDate);
    next.setDate(next.getDate() + days);
    setSelectedDate(next);
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("weatherAstronomy.moonTitle")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 12 }}>
          <ThemedView style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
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

          <ThemedView style={[styles.hero, { backgroundColor: theme.secondaryContainer }]}>
            <Svg width={220} height={220} viewBox="0 0 220 220">
              <Defs>
                <ClipPath id="moonClip">
                  <Circle cx="110" cy="110" r="92" />
                </ClipPath>
              </Defs>
              <Circle cx="110" cy="110" r="92" fill="#D9DCE4" />
              {moon.waxing ? (
                moon.phase < 0.5 ? (
                  <Rect x={110 - 184 * moon.fraction} y="18" width={184 * moon.fraction} height="184" fill="#4A4F5C" clipPath="url(#moonClip)" />
                ) : null
              ) : (
                <Rect x="110" y="18" width={184 * moon.fraction} height="184" fill="#4A4F5C" clipPath="url(#moonClip)" />
              )}
              <Circle cx="110" cy="110" r="92" fill="none" stroke={theme.outline} strokeWidth="2" />
            </Svg>
            <ThemedText type={TextType.XL} bold>{t(`weatherAstronomy.phases.${PHASE_NAMES[moon.phaseName]}`)}</ThemedText>
            <ThemedText type={TextType.L} style={{ color: theme.primary }}>{illumination}%</ThemedText>
          </ThemedView>

          <ThemedView style={styles.metricGrid}>
            {[
              [t("weatherAstronomy.moonAge"), `${moon.ageDays.toFixed(1)} ${t("weatherAstronomy.days")}`],
              [t("weatherAstronomy.moonrise"), formatTime(moon.times.rise, location.timezone, units.timeFormat)],
              [t("weatherAstronomy.moonset"), formatTime(moon.times.set, location.timezone, units.timeFormat)],
              [t("weatherAstronomy.lunarElevation"), `${(moon.position.altitude * 180 / Math.PI).toFixed(1)}°`],
              [t("weatherAstronomy.lunarAzimuth"), `${((moon.position.azimuth * 180 / Math.PI + 180) % 360).toFixed(1)}°`],
              [t("weatherAstronomy.status"), moon.waxing ? t("weatherAstronomy.waxing") : t("weatherAstronomy.waning")],
            ].map(([label, value]) => (
              <ThemedView key={label} style={[styles.metric, { borderColor: theme.outlineVariant, backgroundColor: theme.surface }]}>
                <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>{label}</ThemedText>
                <ThemedText bold>{value}</ThemedText>
              </ThemedView>
            ))}
          </ThemedView>

          <ThemedText type={TextType.L} bold>{t("weatherAstronomy.upcomingPhases")}</ThemedText>
          {events.map((event) => (
            <ThemedView key={event.label} style={{ minHeight: 64, borderRadius: 16, borderWidth: 1, borderColor: theme.outlineVariant, backgroundColor: theme.surface, flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }}>
              <ThemedView style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: theme.secondaryContainer, alignItems: "center", justifyContent: "center" }}>
                <ThemedText>◐</ThemedText>
              </ThemedView>
              <ThemedView style={{ flex: 1 }}>
                <ThemedText bold>{t(`weatherAstronomy.phases.${event.label}`)}</ThemedText>
                <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>{event.date.toLocaleString()}</ThemedText>
              </ThemedView>
            </ThemedView>
          ))}

          <ThemedText type={TextType.L} bold>{t("weatherAstronomy.illuminationTrend")}</ThemedText>
          <ThemedView style={[styles.trend, { backgroundColor: theme.surface, borderColor: theme.outlineVariant }]}>
            <Svg width="100%" height={120} viewBox="0 0 300 120">
              {lunarCycle.map((value, index) => index > 0 ? (
                <Line
                  key={index}
                  x1={10 + (index - 1) * (280 / (lunarCycle.length - 1))}
                  y1={105 - lunarCycle[index - 1] * 0.85}
                  x2={10 + index * (280 / (lunarCycle.length - 1))}
                  y2={105 - value * 0.85}
                  stroke={theme.primary}
                  strokeWidth="3"
                />
              ) : null)}
            </Svg>
          </ThemedView>

          <ThemedText type={TextType.L} bold>{t("weatherAstronomy.myanmarLunarDate")}</ThemedText>
          <ThemedView style={[styles.detailCard, { backgroundColor: theme.secondaryContainer }]}>
            <ThemedText bold>{myanmar.monthMy}</ThemedText>
            <ThemedText type={TextType.SM}>{myanmar.moonPhaseMy}, {t("weatherAstronomy.fortnightDay")} {myanmar.fortnightDay}</ThemedText>
            {myanmar.sabbath && <ThemedText type={TextType.SM}>{t("weatherAstronomy.sabbath")}</ThemedText>}
            <ThemedText type={TextType.XSM} style={{ color: theme.textTint, marginTop: 4 }}>{t("weatherAstronomy.traditionalVsAstronomical")}</ThemedText>
          </ThemedView>
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  hero: { minHeight: 300, borderRadius: 24, alignItems: "center", justifyContent: "center", padding: 12 },
  metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metric: { width: "31%", minHeight: 82, borderRadius: 16, borderWidth: 1, padding: 10, gap: 5 },
  trend: { height: 136, borderRadius: 18, borderWidth: 1, padding: 8 },
  detailCard: { borderRadius: 16, padding: 14, gap: 4 },
});
