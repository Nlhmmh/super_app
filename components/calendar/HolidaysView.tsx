import IconButton from "@/components/IconButton";
import { gregorianToMyanmar, toDateKey } from "@/utils/myanmarCalendar";
import {
  countPublicHolidayDays,
  daysBetweenKeys,
  getHolidayDataset,
  getMyanmarHolidaysAsync,
  groupHolidays,
  type HolidayGroup,
  type MyanmarHoliday,
} from "@/utils/myanmarHolidays";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDeferredComputation } from "./useDeferredComputation";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { keyToDate, OCCASION_ICONS, relativeDayLabel, useCalendarDisplay } from "./CalendarDisplayContext";
import { DateBlock } from "./CalendarImportantDates";
import HolidayDataInfoModal from "./HolidayDataInfoModal";
import { styles as sharedStyles } from "./calendarShared";

type Filter = "all" | "public" | "religious" | "sabbath";
type SabbathItem = { key: string; date: string; fullMoon: boolean; eve: boolean };
const NO_SABBATHS: SabbathItem[] = [];

function sabbathDays(year: number): SabbathItem[] {
  const result: SabbathItem[] = [];
  const date = new Date(year, 0, 1, 12);
  while (date.getFullYear() === year) {
    const mm = gregorianToMyanmar(date);
    if (mm.sabbath === "sabbath") {
      const key = toDateKey(date);
      result.push({ key, date: key, fullMoon: mm.moonPhase === "full", eve: false });
    }
    date.setDate(date.getDate() + 1);
  }
  return result;
}

export default function HolidaysView() {
  const { t } = useTranslation();
  const { palette, useBurmese, locale, formatNumber, transitionMs } = useCalendarDisplay();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [holidays, setHolidays] = useState<MyanmarHoliday[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [infoVisible, setInfoVisible] = useState(false);
  const todayKey = toDateKey(new Date());
  const dataset = getHolidayDataset(year);

  useEffect(() => {
    let cancelled = false;
    setHolidays(null);
    setFailed(false);
    void getMyanmarHolidaysAsync(year, () => cancelled).then(
      (result) => {
        if (!cancelled) setHolidays(result);
      },
      (error: unknown) => {
        console.error("Failed to build Myanmar holiday list", error);
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [year]);

  const groups = useMemo(() => (holidays ? groupHolidays(holidays) : []), [holidays]);
  const computeSabbaths = useCallback(() => (filter === "sabbath" ? sabbathDays(year) : []), [filter, year]);
  const sabbaths = useDeferredComputation(computeSabbaths) ?? NO_SABBATHS;
  const confirmedDays = holidays ? countPublicHolidayDays(holidays, "confirmed") : 0;
  const provisionalDays = holidays ? countPublicHolidayDays(holidays, "provisional") : 0;
  const next = groups.find((group) => group.isPublicHoliday && group.endDate >= todayKey);

  const filtered = groups.filter((group) =>
    filter === "all" ? true : filter === "public" ? group.isPublicHoliday : filter === "religious" ? !group.isPublicHoliday : false,
  );
  const byMonth = useMemo(() => {
    const map = new Map<number, (HolidayGroup | SabbathItem)[]>();
    const items: (HolidayGroup | SabbathItem)[] = filter === "sabbath" ? sabbaths : filtered;
    for (const item of items) {
      const month = Number(("startDate" in item ? item.startDate : item.date).slice(5, 7)) - 1;
      const list = map.get(month);
      if (list) list.push(item);
      else map.set(month, [item]);
    }
    return [...map.entries()];
  }, [filter, filtered, sabbaths]);

  const filters: [Filter, string][] = [
    ["all", "calendar.filter-all"],
    ["public", "calendar.filter-public"],
    ["religious", "calendar.filter-religious"],
    ["sabbath", "calendar.filter-sabbath"],
  ];

  return (
    <View style={styles.container}>
      <View style={sharedStyles.monthHeader}>
        <IconButton
          onIcon="chevron-back"
          offIcon="chevron-back"
          accessibilityLabel={t("calendar.previous-year")}
          onPress={() => setYear((value) => value - 1)}
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={sharedStyles.iconButton}
        />
        <Text accessibilityRole="header" style={[styles.year, { color: palette.text }]}>
          {formatNumber(year)}
        </Text>
        <IconButton
          onIcon="chevron-forward"
          offIcon="chevron-forward"
          accessibilityLabel={t("calendar.next-year")}
          onPress={() => setYear((value) => value + 1)}
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={sharedStyles.iconButton}
        />
        <IconButton
          onIcon="information-circle-outline"
          offIcon="information-circle-outline"
          accessibilityLabel={t("calendar.holiday-data-info")}
          onPress={() => setInfoVisible(true)}
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={sharedStyles.iconButton}
        />
      </View>

      <View style={[styles.summary, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.summaryStat}>
          <Text style={[styles.summaryValue, { color: palette.accents.public }]}>
            {holidays ? formatNumber(confirmedDays) : "—"}
          </Text>
          <Text style={[styles.summaryLabel, { color: palette.muted }]}>{t("calendar.confirmed-public-days")}</Text>
        </View>
        {provisionalDays > 0 && (
          <View style={styles.summaryStat}>
            <Text style={[styles.summaryValue, { color: palette.dayTones.publicProvisional.foreground }]}>
              {formatNumber(provisionalDays)}
            </Text>
            <Text style={[styles.summaryLabel, { color: palette.muted }]}>{t("calendar.provisional-public-days")}</Text>
          </View>
        )}
        <View style={[styles.summaryNext, { borderColor: palette.border }]}>
          <Text style={[styles.summaryLabel, { color: palette.muted }]}>{t("calendar.next-holiday")}</Text>
          <Text numberOfLines={2} style={[styles.nextName, { color: palette.text }]}>
            {next ? (useBurmese ? next.nameMy : next.nameEn) : "—"}
          </Text>
          {next && (
            <Text style={[styles.summaryLabel, { color: palette.primary }]}>
              {next.startDate <= todayKey
                ? t("calendar.relative-ongoing")
                : relativeDayLabel(daysBetweenKeys(todayKey, next.startDate), t, formatNumber)}
            </Text>
          )}
        </View>
      </View>

      {dataset === null || !dataset.announced ? (
        <View style={[styles.notice, { borderColor: palette.dayTones.publicProvisional.border, backgroundColor: palette.dayTones.publicProvisional.background }]}>
          <Ionicons name="alert-circle-outline" size={16} color={palette.dayTones.publicProvisional.foreground} />
          <Text style={[styles.noticeText, { color: palette.dayTones.publicProvisional.foreground }]}>
            {t("calendar.year-not-announced")}
          </Text>
        </View>
      ) : (
        dataset.records.some((record) => record.status === "provisional") && (
          <View style={[styles.notice, { borderColor: palette.border, backgroundColor: palette.surfaceRaised }]}>
            <Ionicons name="information-circle-outline" size={16} color={palette.muted} />
            <Text style={[styles.noticeText, { color: palette.muted }]}>{t("calendar.year-partly-provisional")}</Text>
          </View>
        )
      )}

      <View accessibilityRole="tablist" style={styles.filters}>
        {filters.map(([key, label]) => {
          const selected = filter === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setFilter(key)}
              style={[styles.filter, { backgroundColor: selected ? palette.primary : palette.surface, borderColor: selected ? palette.primary : palette.border }]}
            >
              <Text numberOfLines={2} style={[styles.filterText, { color: selected ? palette.selectedText : palette.text }]}>
                {t(label)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {failed ? (
        <Text style={[styles.empty, { color: palette.accents.public }]}>{t("calendar.holidays-load-error")}</Text>
      ) : holidays === null ? (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={palette.primary} />
          <Text style={[styles.empty, { color: palette.muted }]}>{t("general.loading")}</Text>
        </View>
      ) : byMonth.length === 0 ? (
        <Text style={[styles.empty, { color: palette.muted }]}>{t("calendar.no-holidays-for-filter")}</Text>
      ) : (
        <Animated.View key={`${year}-${filter}`} entering={transitionMs > 0 ? FadeIn.duration(transitionMs) : undefined} style={styles.list}>
          {byMonth.map(([month, items]) => (
            <View key={month} style={[styles.monthGroup, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text accessibilityRole="header" style={[styles.monthTitle, { color: palette.muted }]}>
                {new Date(year, month, 1).toLocaleDateString(locale, { month: "long" })}
              </Text>
              {items.map((item) =>
                "startDate" in item ? (
                  <HolidayRow key={`${item.id}-${item.startDate}-${item.status}`} group={item} todayKey={todayKey} />
                ) : (
                  <View key={item.key} style={styles.row}>
                    <DateBlock startDate={item.date} endDate={item.date} color={palette.accents.sabbath} />
                    <Ionicons name={OCCASION_ICONS.sabbath} size={14} color={palette.accents.sabbath} />
                    <Text style={[styles.rowName, { color: palette.text }]}>
                      {t(item.fullMoon ? "calendar.full-moon-sabbath" : "calendar.sabbath")}
                    </Text>
                  </View>
                ),
              )}
            </View>
          ))}
        </Animated.View>
      )}

      <HolidayDataInfoModal visible={infoVisible} onClose={() => setInfoVisible(false)} year={year} />
    </View>
  );
}

function HolidayRow({ group, todayKey }: { group: HolidayGroup; todayKey: string }) {
  const { t } = useTranslation();
  const { palette, useBurmese, locale, formatNumber } = useCalendarDisplay();
  const color = group.isPublicHoliday ? palette.accents.public : palette.accents.festival;
  const statusKey =
    group.status === "confirmed" ? "calendar.status-official" : group.status === "provisional" ? "calendar.status-provisional" : "calendar.status-calculated";
  const past = group.endDate < todayKey;
  const range =
    group.dayCount > 1
      ? t("calendar.holiday-range", {
          start: keyToDate(group.startDate).toLocaleDateString(locale, { day: "numeric", month: "short" }),
          end: keyToDate(group.endDate).toLocaleDateString(locale, { day: "numeric", month: "short" }),
          count: group.dayCount,
          days: formatNumber(group.dayCount),
        })
      : keyToDate(group.startDate).toLocaleDateString(locale, { weekday: "long" });
  return (
    <View
      accessible
      accessibilityLabel={[useBurmese ? group.nameMy : group.nameEn, range, t(statusKey)].join(", ")}
      style={[styles.row, past && styles.past]}
    >
      <DateBlock startDate={group.startDate} endDate={group.endDate} color={color} />
      <View style={styles.rowCopy}>
        <Text style={[styles.rowName, { color: palette.text }]}>{useBurmese ? group.nameMy : group.nameEn}</Text>
        <Text style={[styles.rowSecondary, { color: palette.muted }]}>{useBurmese ? group.nameEn : group.nameMy}</Text>
        <Text style={[styles.rowSecondary, { color: palette.muted }]}>{range}</Text>
      </View>
      <View style={[styles.badge, group.status === "confirmed" && group.isPublicHoliday ? { backgroundColor: color } : { borderColor: color, borderWidth: 1 }]}>
        <Text style={[styles.badgeText, { color: group.status === "confirmed" && group.isPublicHoliday ? palette.dayTones.public.foreground : color }]}>
          {t(statusKey)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  year: { flex: 1, textAlign: "center", fontSize: 22, fontWeight: "800" },
  summary: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  summaryStat: { minWidth: 64, justifyContent: "center" },
  summaryValue: { fontSize: 26, fontWeight: "800" },
  summaryLabel: { fontSize: 11, lineHeight: 15 },
  summaryNext: {
    flex: 1,
    minWidth: 0,
    borderLeftWidth: StyleSheet.hairlineWidth,
    paddingLeft: 12,
    justifyContent: "center",
    gap: 1,
  },
  nextName: { fontSize: 14, fontWeight: "700" },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 18 },
  filters: { flexDirection: "row", gap: 6 },
  filter: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
  },
  filterText: { fontSize: 12, fontWeight: "600", textAlign: "center" },
  loading: { minHeight: 72, alignItems: "center", justifyContent: "center", gap: 8 },
  empty: { fontSize: 13, textAlign: "center", paddingVertical: 12 },
  list: { gap: 10 },
  monthGroup: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  monthTitle: { fontSize: 12, fontWeight: "700", letterSpacing: 0.4 },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
  past: { opacity: 0.6 },
  rowCopy: { flex: 1, minWidth: 0 },
  rowName: { flexShrink: 1, fontSize: 14, fontWeight: "600" },
  rowSecondary: { fontSize: 11, lineHeight: 16 },
  badge: { borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, maxWidth: 96 },
  badgeText: { fontSize: 10, fontWeight: "700", textAlign: "center" },
});
