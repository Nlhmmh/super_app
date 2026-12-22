import IconButton from "@/components/IconButton";
import PressedButton from "@/components/PressedButton";
import { gregorianToMyanmar, toDateKey } from "@/utils/myanmarCalendar";
import { getMyanmarHolidaysAsync, type MyanmarHoliday } from "@/utils/myanmarHolidays";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { lunarMonthLabel, OCCASION_ICONS, useCalendarDisplay } from "./CalendarDisplayContext";
import { type CalendarTab, styles as sharedStyles } from "./calendarShared";

type MonthSummary = { publicDays: number; provisionalDays: number; festivals: number };

function summarise(holidays: readonly MyanmarHoliday[], month: number): MonthSummary {
  const prefix = `-${String(month + 1).padStart(2, "0")}-`;
  const inMonth = holidays.filter((holiday) => holiday.date.slice(4, 8) === prefix);
  const dates = (status: MyanmarHoliday["status"]) =>
    new Set(inMonth.filter((h) => h.isPublicHoliday && h.status === status).map((h) => h.date)).size;
  return {
    publicDays: dates("confirmed"),
    provisionalDays: dates("provisional"),
    festivals: new Set(inMonth.filter((h) => !h.isPublicHoliday).map((h) => h.id)).size,
  };
}

export function YearView({
  displayDate,
  setDisplayDate,
  setSelectedKey,
  setTab,
}: {
  displayDate: Date;
  setDisplayDate: (date: Date) => void;
  setSelectedKey: (key: string) => void;
  setTab: (tab: CalendarTab) => void;
}) {
  const { t } = useTranslation();
  const { palette, useBurmese, locale, formatNumber, transitionMs } = useCalendarDisplay();
  const { width, fontScale } = useWindowDimensions();
  const year = displayDate.getFullYear();
  const [holidays, setHolidays] = useState<MyanmarHoliday[] | null>(null);
  const columns = width < 340 || fontScale > 1.3 ? 2 : 3;
  const now = new Date();

  useEffect(() => {
    let cancelled = false;
    setHolidays(null);
    void getMyanmarHolidaysAsync(year, () => cancelled).then(
      (result) => {
        if (!cancelled) setHolidays(result);
      },
      () => {
        if (!cancelled) setHolidays([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [year]);

  // Lunar ranges from each month's actual first and last day.
  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, month) => {
        const start = gregorianToMyanmar(new Date(year, month, 1, 12));
        const end = gregorianToMyanmar(new Date(year, month + 1, 0, 12));
        const lunar =
          start.monthId === end.monthId
            ? lunarMonthLabel(start, useBurmese, t)
            : `${lunarMonthLabel(start, useBurmese, t)} – ${lunarMonthLabel(end, useBurmese, t)}`;
        return { month, lunar };
      }),
    [t, useBurmese, year],
  );

  const changeYear = (delta: number) =>
    setDisplayDate(new Date(year + delta, displayDate.getMonth(), 1));

  return (
    <View style={styles.container}>
      <View style={sharedStyles.monthHeader}>
        <IconButton
          onIcon="chevron-back"
          offIcon="chevron-back"
          accessibilityLabel={t("calendar.previous-year")}
          onPress={() => changeYear(-1)}
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={sharedStyles.iconButton}
        />
        <View style={styles.titleBlock}>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
            {formatNumber(year)}
          </Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            {t("calendar.myanmar-era-short", {
              year: `${formatNumber(year - 639)}–${formatNumber(year - 638)}`,
            })}
          </Text>
        </View>
        <IconButton
          onIcon="chevron-forward"
          offIcon="chevron-forward"
          accessibilityLabel={t("calendar.next-year")}
          onPress={() => changeYear(1)}
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={sharedStyles.iconButton}
        />
      </View>

      <Animated.View
        key={year}
        entering={transitionMs > 0 ? FadeIn.duration(transitionMs) : undefined}
        style={styles.grid}
      >
        {months.map(({ month, lunar }) => {
          const date = new Date(year, month, 1);
          const current = now.getFullYear() === year && now.getMonth() === month;
          const summary = holidays ? summarise(holidays, month) : null;
          const major = (summary?.publicDays ?? 0) + (summary?.provisionalDays ?? 0) >= 3;
          const monthName = date.toLocaleString(locale, { month: "long" });
          const counts = summary
            ? [
                summary.publicDays > 0 &&
                  t("calendar.public-days", { count: summary.publicDays, days: formatNumber(summary.publicDays) }),
                summary.provisionalDays > 0 &&
                  t("calendar.provisional-days", { count: summary.provisionalDays, days: formatNumber(summary.provisionalDays) }),
              ].filter(Boolean)
            : [];
          return (
            <PressedButton
              key={month}
              animatePress
              accessibilityRole="button"
              accessibilityLabel={[monthName, formatNumber(year), lunar, ...counts, current ? t("calendar.current-month") : null]
                .filter(Boolean)
                .join(", ")}
              onPress={() => {
                setDisplayDate(date);
                setSelectedKey(toDateKey(current ? now : date));
                setTab("month");
              }}
              style={[
                styles.card,
                {
                  width: `${100 / columns - 2}%`,
                  backgroundColor: major ? palette.dayTones.festival.background : palette.surface,
                  borderColor: current ? palette.todayRing : palette.border,
                  borderWidth: current ? 2 : StyleSheet.hairlineWidth,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.month, { color: major ? palette.dayTones.festival.foreground : palette.text }]}
              >
                {monthName}
              </Text>
              <Text numberOfLines={2} style={[styles.lunar, { color: major ? palette.dayTones.festival.muted : palette.muted }]}>
                {lunar}
              </Text>
              <View style={styles.badges}>
                {summary === null ? (
                  <ActivityIndicator size="small" color={palette.primary} />
                ) : (
                  <>
                    {summary.publicDays + summary.provisionalDays > 0 && (
                      <View
                        style={[
                          styles.countBadge,
                          summary.publicDays > 0
                            ? { backgroundColor: palette.dayTones.public.background }
                            : { backgroundColor: palette.dayTones.publicProvisional.background, borderColor: palette.dayTones.publicProvisional.border, borderWidth: 1, borderStyle: "dashed" },
                        ]}
                      >
                        <Ionicons
                          name={summary.publicDays > 0 ? OCCASION_ICONS.public : OCCASION_ICONS.provisional}
                          size={10}
                          color={summary.publicDays > 0 ? palette.dayTones.public.foreground : palette.dayTones.publicProvisional.foreground}
                        />
                        <Text
                          style={[
                            styles.countText,
                            { color: summary.publicDays > 0 ? palette.dayTones.public.foreground : palette.dayTones.publicProvisional.foreground },
                          ]}
                        >
                          {formatNumber(summary.publicDays + summary.provisionalDays)}
                        </Text>
                      </View>
                    )}
                    {summary.festivals > 0 && (
                      <Ionicons name={OCCASION_ICONS.festival} size={12} color={palette.accents.festival} />
                    )}
                  </>
                )}
              </View>
            </PressedButton>
          );
        })}
      </Animated.View>
      <Text style={[styles.footnote, { color: palette.muted }]}>{t("calendar.year-view-hint")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  titleBlock: {
    flex: 1,
    alignItems: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 11,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
  },
  card: {
    minHeight: 84,
    borderRadius: 14,
    padding: 9,
    gap: 3,
  },
  month: {
    fontSize: 14,
    fontWeight: "700",
  },
  lunar: {
    fontSize: 10,
    lineHeight: 14,
  },
  badges: {
    minHeight: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: "auto",
  },
  countBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  countText: {
    fontSize: 10,
    fontWeight: "800",
  },
  footnote: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
});
